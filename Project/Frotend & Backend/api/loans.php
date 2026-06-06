<?php
require_once 'config.php';

$action = $_GET['action'] ?? '';
$loanId = $_GET['id'] ?? '';
$data = json_decode(file_get_contents("php://input"), true);

if ($_SERVER['REQUEST_METHOD'] === 'GET' && empty($action)) {
    $stmt = $pdo->query("SELECT * FROM loans");
    $loans = $stmt->fetchAll();
    $result = [];
    foreach ($loans as $l) {
        $loan = [
            "id" => $l['id'] ?? '', "code" => $l['code'] ?? '', "userId" => $l['user_id'] ?? '', "userCode" => $l['user_code'] ?? '',
            "userTaxId" => $l['user_tax_id'] ?? '', "amount" => (float)($l['amount'] ?? 0), "months" => (int)($l['months'] ?? 0),
            "type" => $l['type'] ?? '', "justification" => $l['justification'] ?? '', "pd" => (float)($l['pd'] ?? 0),
            "lgd" => (float)($l['lgd'] ?? 0), "el" => (float)($l['el'] ?? 0), "status" => $l['status'] ?? 'pending',
            "date" => $l['application_date'] ?? '', "assignedAdminId" => $l['assigned_admin_id'] ?? '',
            "dataVerified" => (bool)($l['data_verified'] ?? false), "teiresiasClean" => (bool)($l['teiresias_clean'] ?? false),
            "correctionAttempts" => (int)($l['correction_attempts'] ?? 0), "rejectionReason" => $l['rejection_reason'] ?? null,
            "approvalDate" => $l['approval_date'] ?? null, "adminSignature" => $l['admin_signature'] ?? null,
            "paidInstallments" => (int)($l['paid_installments'] ?? 0), "payoffDate" => $l['payoff_date'] ?? null,
            "acknowledgedPayoff" => (bool)($l['acknowledged_payoff'] ?? false), "firstName" => $l['first_name'] ?? '',
            "lastName" => $l['last_name'] ?? '', "taxId" => $l['tax_id'] ?? '', "phone" => $l['phone'] ?? '',
            "address" => $l['address'] ?? '', "job" => $l['job'] ?? '', "income" => (float)($l['income'] ?? 0),
            "idType" => $l['id_type'] ?? '', "idNumber" => $l['id_number'] ?? '', "idDate" => $l['id_date'] ?? '',
            "idExpiry" => $l['id_expiry'] ?? '', "idAuthority" => $l['id_authority'] ?? '', "birthDate" => $l['birth_date'] ?? '',
            "signature" => $l['signature'] ?? ''
        ];
        // Δόσεις
        $stmtI = $pdo->prepare("SELECT * FROM installments WHERE loan_id = ? ORDER BY installment_number ASC"); $stmtI->execute([$l['id']]);
        $loan['installments'] = array_map(function($i) { return ["number" => (int)($i['installment_number'] ?? 0), "dueDate" => $i['due_date'] ?? '', "amount" => (float)($i['amount'] ?? 0), "status" => $i['status'] ?? 'unpaid', "paymentDate" => $i['payment_date'] ?? null, "wasOverdue" => (bool)($i['was_overdue'] ?? false)]; }, $stmtI->fetchAll());
        // Ιστορικό πληρωμών
        $stmtH = $pdo->prepare("SELECT * FROM payment_history WHERE loan_id = ? ORDER BY payment_date DESC"); $stmtH->execute([$l['id']]);
        $loan['paymentHistory'] = array_map(function($h) { return ["date" => $h['payment_date'] ?? '', "count" => (int)($h['installments_count'] ?? 0), "wasOverdue" => (bool)($h['was_overdue'] ?? false)]; }, $stmtH->fetchAll());
        $result[] = $loan;
    }
    echo json_encode($result);
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST' && empty($action)) {
    // Νέα αίτηση δανείου
    $sql = "INSERT INTO loans (id, code, user_id, user_code, user_tax_id, amount, months, type, justification, pd, lgd, el, status, application_date, assigned_admin_id, first_name, last_name, tax_id, phone, address, job, income, id_type, id_number, id_date, id_expiry, id_authority, birth_date, signature) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$data['id'], $data['code'], $data['userId'], $data['userCode'], $data['userTaxId'], $data['amount'], $data['months'], $data['type'], $data['justification'], $data['pd'], $data['lgd'], $data['el'], $data['status'], $data['assignedAdminId'], $data['firstName'], $data['lastName'], $data['taxId'], $data['phone'], $data['address'], $data['job'], $data['income'], $data['idType'], $data['idNumber'], $data['idDate'], $data['idExpiry'], $data['idAuthority'], $data['birthDate'], $data['signature']]);
    echo json_encode(["message" => "Η αίτηση υποβλήθηκε."]);
} elseif ($action === 'status' && $_SERVER['REQUEST_METHOD'] === 'PUT') {
    // Ενημέρωση κατάστασης (π.χ. Έγκριση/Απόρριψη)
    $status = $data['status'];
    if ($status === 'archived') {
        $stmt = $pdo->prepare("UPDATE loans SET status=?, admin_signature=?, approval_date=NOW() WHERE id=?");
        $stmt->execute([$status, $data['adminSignature'], $loanId]);
        // Δημιουργία πλάνου δόσεων
        $stmtL = $pdo->prepare("SELECT amount, months FROM loans WHERE id=?"); $stmtL->execute([$loanId]); $l = $stmtL->fetch();
        $base = (float)$l['amount'] / (int)$l['months']; $instAmount = $base * 1.1;
        for ($i = 1; $i <= (int)$l['months']; $i++) {
            $stmtI = $pdo->prepare("INSERT INTO installments (loan_id, installment_number, due_date, amount, status) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MONTH), ?, 'unpaid')");
            $stmtI->execute([$loanId, $i, $i, $instAmount]);
        }
    } else {
        $stmt = $pdo->prepare("UPDATE loans SET status=?, rejection_reason=? WHERE id=?");
        $stmt->execute([$status, $data['rejectionReason'] ?? null, $loanId]);
    }
    echo json_encode(["message" => "Η κατάσταση ενημερώθηκε."]);
} elseif ($action === 'pay' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    // Πληρωμή δόσεων
    $count = (int)$data['count'];
    $stmt = $pdo->prepare("SELECT * FROM installments WHERE loan_id = ? AND status = 'unpaid' ORDER BY installment_number ASC LIMIT ?");
    $stmt->execute([$loanId, $count]);
    $insts = $stmt->fetchAll();
    foreach ($insts as $inst) {
        $pdo->prepare("UPDATE installments SET status = 'paid', payment_date = NOW() WHERE id = ?")->execute([$inst['id']]);
    }
    // Ενημέρωση συνόλου πληρωμένων στο δάνειο
    $stmtL = $pdo->prepare("SELECT paid_installments, months FROM loans WHERE id = ?"); $stmtL->execute([$loanId]); $l = $stmtL->fetch();
    $newPaid = (int)$l['paid_installments'] + count($insts);
    $payoffDate = ($newPaid >= (int)$l['months']) ? 'NOW()' : 'NULL';
    $pdo->prepare("UPDATE loans SET paid_installments = ?, payoff_date = $payoffDate WHERE id = ?")->execute([$newPaid, $loanId]);
    $pdo->prepare("INSERT INTO payment_history (loan_id, payment_date, installments_count) VALUES (?, NOW(), ?)")->execute([$loanId, count($insts)]);
    echo json_encode(["message" => "Επιτυχής πληρωμή!"]);
} elseif ($action === 'sync' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $pdo->exec("SET FOREIGN_KEY_CHECKS = 0;");
    
    // Collect incoming loan IDs to delete any loan that was deleted in frontend
    $incomingIds = [];
    foreach ($data as $l) {
        $incomingIds[] = $l['id'];
    }
    if (!empty($incomingIds)) {
        $inClause = implode(',', array_fill(0, count($incomingIds), '?'));
        $pdo->prepare("DELETE FROM loans WHERE id NOT IN ($inClause)")->execute($incomingIds);
    } else {
        $pdo->query("DELETE FROM loans");
    }

    foreach ($data as $l) {
        $appDate = !empty($l['date']) ? date('Y-m-d H:i:s', strtotime($l['date'])) : date('Y-m-d H:i:s');
        $apprDate = !empty($l['approvalDate']) ? date('Y-m-d H:i:s', strtotime($l['approvalDate'])) : null;
        $payoffDate = !empty($l['payoffDate']) ? date('Y-m-d H:i:s', strtotime($l['payoffDate'])) : null;

        $stmt = $pdo->prepare("REPLACE INTO loans (id, code, user_id, user_code, user_tax_id, amount, months, type, justification, pd, lgd, el, status, application_date, assigned_admin_id, data_verified, teiresias_clean, correction_attempts, rejection_reason, approval_date, admin_signature, paid_installments, payoff_date, acknowledged_payoff, first_name, last_name, tax_id, phone, address, job, income, id_type, id_number, id_date, id_expiry, id_authority, birth_date, signature) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $l['id'], $l['code'], $l['userId'], $l['userCode'], $l['userTaxId'], $l['amount'], $l['months'],
            $l['type'], $l['justification'], $l['pd'], $l['lgd'], $l['el'], $l['status'], $appDate,
            $l['assignedAdminId'], (int)($l['dataVerified'] ?? 0), (int)($l['teiresiasClean'] ?? 0),
            (int)($l['correctionAttempts'] ?? 0), $l['rejectionReason'] ?? null, $apprDate,
            $l['adminSignature'] ?? null, (int)($l['paidInstallments'] ?? 0), $payoffDate,
            (int)($l['acknowledgedPayoff'] ?? 0), $l['firstName'], $l['lastName'], $l['taxId'], $l['phone'],
            $l['address'], $l['job'], $l['income'], $l['idType'], $l['idNumber'], $l['idDate'], $l['idExpiry'],
            $l['idAuthority'], $l['birthDate'], $l['signature']
        ]);

        $incomingInstNumbers = [];
        if (!empty($l['installments'])) {
            foreach ($l['installments'] as $inst) {
                $incomingInstNumbers[] = $inst['number'];
                $instDue = !empty($inst['dueDate']) ? date('Y-m-d H:i:s', strtotime($inst['dueDate'])) : null;
                $instPay = !empty($inst['paymentDate']) ? date('Y-m-d H:i:s', strtotime($inst['paymentDate'])) : null;
                $stmtI = $pdo->prepare("REPLACE INTO installments (loan_id, installment_number, due_date, amount, status, payment_date, was_overdue) VALUES (?, ?, ?, ?, ?, ?, ?)");
                $stmtI->execute([$l['id'], $inst['number'], $instDue, $inst['amount'], $inst['status'], $instPay, (int)($inst['wasOverdue'] ?? 0)]);
            }
        }
        if (!empty($incomingInstNumbers)) {
            $inClause = implode(',', array_fill(0, count($incomingInstNumbers), '?'));
            $params = array_merge([$l['id']], $incomingInstNumbers);
            $pdo->prepare("DELETE FROM installments WHERE loan_id = ? AND installment_number NOT IN ($inClause)")->execute($params);
        } else {
            $pdo->prepare("DELETE FROM installments WHERE loan_id = ?")->execute([$l['id']]);
        }

        $incomingHistDates = [];
        if (!empty($l['paymentHistory'])) {
            foreach ($l['paymentHistory'] as $h) {
                $hDate = !empty($h['date']) ? date('Y-m-d H:i:s', strtotime($h['date'])) : date('Y-m-d H:i:s');
                $incomingHistDates[] = $hDate;
                $stmtH = $pdo->prepare("INSERT IGNORE INTO payment_history (loan_id, payment_date, installments_count, was_overdue) VALUES (?, ?, ?, ?)");
                $stmtH->execute([$l['id'], $hDate, $h['count'], (int)($h['wasOverdue'] ?? 0)]);
            }
        }
        if (!empty($incomingHistDates)) {
            $inClause = implode(',', array_fill(0, count($incomingHistDates), '?'));
            $params = array_merge([$l['id']], $incomingHistDates);
            $pdo->prepare("DELETE FROM payment_history WHERE loan_id = ? AND payment_date NOT IN ($inClause)")->execute($params);
        } else {
            $pdo->prepare("DELETE FROM payment_history WHERE loan_id = ?")->execute([$l['id']]);
        }
    }
    $pdo->exec("SET FOREIGN_KEY_CHECKS = 1;");
    echo json_encode(["message" => "Συγχρονισμός δανείων επιτυχής."]);
}
?>
