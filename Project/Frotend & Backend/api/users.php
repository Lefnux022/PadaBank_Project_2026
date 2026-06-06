<?php
require_once 'config.php';

$action = $_GET['action'] ?? '';
$userId = $_GET['id'] ?? '';
$data = json_decode(file_get_contents("php://input"), true);

function normalizeDateForDb($value) {
    if (empty($value) || $value === '0000-00-00 00:00:00') {
        return date('Y-m-d H:i:s');
    }

    $formats = [
        'Y-m-d H:i:s',
        'Y-m-d\\TH:i:s',
        'Y-m-d',
        'd-m-Y H:i:s',
        'd-m-Y',
        'd/m/Y H:i:s',
        'd/m/Y'
    ];

    foreach ($formats as $format) {
        $dt = DateTime::createFromFormat($format, $value);
        if ($dt instanceof DateTime) {
            return $dt->format('Y-m-d H:i:s');
        }
    }

    $timestamp = strtotime($value);
    return $timestamp !== false
        ? date('Y-m-d H:i:s', $timestamp)
        : date('Y-m-d H:i:s');
}

function formatDateForFrontend($value) {
    if (empty($value) || $value === '0000-00-00 00:00:00') {
        return null;
    }

    $timestamp = strtotime($value);
    return $timestamp !== false
        ? date('d-m-Y H:i:s', $timestamp)
        : null;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && empty($action)) {
    // Ανάκτηση όλων των χρηστών
    $stmt = $pdo->query("SELECT * FROM users");
    $users = $stmt->fetchAll();
    $result = [];

    foreach ($users as $user) {
        $u = [
            "id" => $user['id'],
            "clientCode" => $user['client_code'],
            "username" => $user['username'],
            "password" => $user['password'],
            "email" => $user['email'],
            "firstName" => $user['first_name'],
            "lastName" => $user['last_name'],
            "taxId" => $user['tax_id'],
            "role" => $user['role'],
            "phone" => $user['phone'],
            "address" => $user['address'],
            "job" => $user['job'],
            "income" => (float)$user['income'],
            "idType" => $user['id_type'],
            "idNumber" => $user['id_number'],
            "idDate" => $user['id_date'],
            "idExpiry" => $user['id_expiry'],
            "idAuthority" => $user['id_authority'],
            "birthDate" => $user['birth_date'],
            "signature" => $user['signature'],
            "specialty" => $user['specialty'],
            "assignedAdminId" => $user['assigned_admin_id'],
            "registrationDate" => $user['registration_date'],
            "lastProfileUpdateDate" => $user['last_profile_update_date']
        ];

        // Ειδοποιήσεις
        $stmtN = $pdo->prepare("SELECT * FROM notifications WHERE user_id = ?");
        $stmtN->execute([$user['id']]);
        $u['notifications'] = array_map(function($n) {
            return [
                "id" => $n['id'],
                "message" => $n['message'],
                "type" => $n['type'],
                "date" => $n['created_at'],
                "read" => (bool)$n['is_read']
            ];
        }, $stmtN->fetchAll());

        // Εκκρεμή αιτήματα
        $stmtP = $pdo->prepare("SELECT * FROM pending_profile_updates WHERE user_id = ?");
        $stmtP->execute([$user['id']]);
        $p = $stmtP->fetch();
        if ($p) {
            $u['pendingProfileUpdate'] = [
                "firstName" => $p['first_name'],
                "lastName" => $p['last_name'],
                "taxId" => $p['tax_id'],
                "birthDate" => $p['birth_date'],
                "idNumber" => $p['id_number'],
                "idAuthority" => $p['id_authority'],
                "idDate" => $p['id_date'],
                "idExpiry" => $p['id_expiry'],
                "address" => $p['address'],
                "phone" => $p['phone'],
                "job" => $p['job'],
                "income" => (float)$p['income'],
                "status" => $p['status'],
                "dataVerified" => (bool)$p['data_verified'],
                "requestDate" => $p['request_date']
            ];
        }

        // Ιστορικό αλλαγών προφίλ
        $stmtH = $pdo->prepare("SELECT * FROM profile_update_history WHERE user_id = ? ORDER BY action_date DESC");
        $stmtH->execute([$user['id']]);
        $u['profileUpdateHistory'] = array_map(function($h) {
            return [
                "date" => formatDateForFrontend($h['action_date']),
                "status" => $h['action_type'],
                "reason" => $h['reason']
            ];
        }, $stmtH->fetchAll());

        $result[] = $u;
    }

    echo json_encode($result);

} elseif ($action === 'profile-request' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    // Υποβολή αιτήματος αλλαγής προφίλ
    $stmt = $pdo->prepare("REPLACE INTO pending_profile_updates (user_id, first_name, last_name, tax_id, birth_date, id_number, id_authority, id_date, id_expiry, address, phone, job, income, status, data_verified, request_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', false, NOW())");
    $stmt->execute([
        $userId,
        $data['firstName'],
        $data['lastName'],
        $data['taxId'],
        $data['birthDate'],
        $data['idNumber'],
        $data['idAuthority'],
        $data['idDate'],
        $data['idExpiry'],
        $data['address'],
        $data['phone'],
        $data['job'],
        $data['income']
    ]);

    echo json_encode(["message" => "Το αίτημα υποβλήθηκε."]);

} elseif ($action === 'approve-profile' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    // Έγκριση προφίλ
    $stmt = $pdo->prepare("SELECT * FROM pending_profile_updates WHERE user_id = ?");
    $stmt->execute([$userId]);
    $p = $stmt->fetch();

    if ($p) {
        $stmtU = $pdo->prepare("UPDATE users SET first_name=?, last_name=?, tax_id=?, birth_date=?, id_number=?, id_authority=?, id_date=?, id_expiry=?, address=?, phone=?, job=?, income=?, last_profile_update_date=NOW() WHERE id=?");
        $stmtU->execute([
            $p['first_name'],
            $p['last_name'],
            $p['tax_id'],
            $p['birth_date'],
            $p['id_number'],
            $p['id_authority'],
            $p['id_date'],
            $p['id_expiry'],
            $p['address'],
            $p['phone'],
            $p['job'],
            $p['income'],
            $userId
        ]);

        $pdo->prepare("DELETE FROM pending_profile_updates WHERE user_id = ?")
            ->execute([$userId]);

        $pdo->prepare("INSERT INTO profile_update_history (user_id, action_type, action_date) VALUES (?, 'approved', NOW())")
            ->execute([$userId]);

        echo json_encode(["message" => "Το προφίλ ενημερώθηκε!"]);
    }

} elseif ($action === 'sync' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    // Συγχρονισμός όλου του πίνακα users
    $pdo->exec("SET FOREIGN_KEY_CHECKS = 0;");

    // Collect incoming user IDs to delete any user that was deleted in frontend
    $incomingIds = [];
    foreach ($data as $u) {
        $incomingIds[] = $u['id'];
    }

    if (!empty($incomingIds)) {
        $inClause = implode(',', array_fill(0, count($incomingIds), '?'));
        $pdo->prepare("DELETE FROM users WHERE id NOT IN ($inClause)")->execute($incomingIds);
    } else {
        $pdo->query("DELETE FROM users");
    }

    foreach ($data as $u) {
        // Διατήρηση registration_date: χρησιμοποιούμε INSERT...ON DUPLICATE KEY UPDATE
        // ώστε το registration_date να ΜΗΝ αντικαθίσταται σε υπάρχοντες χρήστες
        $regDate = !empty($u['registrationDate'])
            ? normalizeDateForDb($u['registrationDate'])
            : date('Y-m-d H:i:s');

        $lastUpdate = !empty($u['lastProfileUpdateDate'])
            ? normalizeDateForDb($u['lastProfileUpdateDate'])
            : null;

        $stmt = $pdo->prepare("INSERT INTO users (id, client_code, username, password, email, first_name, last_name, tax_id, role, phone, address, job, income, id_type, id_number, id_date, id_expiry, id_authority, birth_date, signature, specialty, assigned_admin_id, registration_date, last_profile_update_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE client_code=VALUES(client_code), username=VALUES(username), password=VALUES(password), email=VALUES(email), first_name=VALUES(first_name), last_name=VALUES(last_name), tax_id=VALUES(tax_id), role=VALUES(role), phone=VALUES(phone), address=VALUES(address), job=VALUES(job), income=VALUES(income), id_type=VALUES(id_type), id_number=VALUES(id_number), id_date=VALUES(id_date), id_expiry=VALUES(id_expiry), id_authority=VALUES(id_authority), birth_date=VALUES(birth_date), signature=VALUES(signature), specialty=VALUES(specialty), assigned_admin_id=VALUES(assigned_admin_id), last_profile_update_date=VALUES(last_profile_update_date), registration_date=COALESCE(registration_date, VALUES(registration_date))");
        $stmt->execute([
            $u['id'],
            $u['clientCode'] ?? null,
            $u['username'],
            $u['password'],
            $u['email'],
            $u['firstName'],
            $u['lastName'],
            $u['taxId'],
            $u['role'],
            $u['phone'],
            $u['address'] ?? null,
            $u['job'] ?? null,
            $u['income'] ?? 0,
            $u['idType'] ?? 'identity',
            $u['idNumber'] ?? null,
            $u['idDate'] ?? null,
            $u['idExpiry'] ?? null,
            $u['idAuthority'] ?? null,
            $u['birthDate'] ?? null,
            $u['signature'] ?? null,
            $u['specialty'] ?? null,
            $u['assignedAdminId'] ?? null,
            $regDate,
            $lastUpdate
        ]);

        // Συγχρονισμός ειδοποιήσεων
        $incomingNotifIds = [];
        if (!empty($u['notifications'])) {
            foreach ($u['notifications'] as $n) {
                $incomingNotifIds[] = $n['id'];
                $notifDate = !empty($n['date'])
                    ? normalizeDateForDb($n['date'])
                    : date('Y-m-d H:i:s');

                $stmtN = $pdo->prepare("INSERT INTO notifications (id, user_id, message, type, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE message=VALUES(message), type=VALUES(type), is_read=GREATEST(is_read, VALUES(is_read)), created_at=VALUES(created_at)");
                $stmtN->execute([
                    $n['id'],
                    $u['id'],
                    $n['message'],
                    $n['type'],
                    (int)$n['read'],
                    $notifDate
                ]);
            }
        }

        if (!empty($incomingNotifIds)) {
            $inClause = implode(',', array_fill(0, count($incomingNotifIds), '?'));
            $params = array_merge([$u['id']], $incomingNotifIds);
            $pdo->prepare("DELETE FROM notifications WHERE user_id = ? AND id NOT IN ($inClause)")->execute($params);
        } else {
            $pdo->prepare("DELETE FROM notifications WHERE user_id = ?")->execute([$u['id']]);
        }

        // Συγχρονισμός εκκρεμούς αιτήματος προφίλ
        if (!empty($u['pendingProfileUpdate'])) {
            $p = $u['pendingProfileUpdate'];
            $reqDate = !empty($p['requestDate'])
                ? normalizeDateForDb($p['requestDate'])
                : date('Y-m-d H:i:s');

            $stmtP = $pdo->prepare("REPLACE INTO pending_profile_updates (user_id, first_name, last_name, tax_id, birth_date, id_number, id_authority, id_date, id_expiry, address, phone, job, income, status, data_verified, request_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmtP->execute([
                $u['id'],
                $p['firstName'],
                $p['lastName'],
                $p['taxId'],
                $p['birthDate'],
                $p['idNumber'],
                $p['idAuthority'],
                $p['idDate'],
                $p['idExpiry'],
                $p['address'],
                $p['phone'],
                $p['job'],
                $p['income'],
                $p['status'],
                (int)$p['dataVerified'],
                $reqDate
            ]);
        } else {
            $pdo->prepare("DELETE FROM pending_profile_updates WHERE user_id = ?")->execute([$u['id']]);
        }

        // Συγχρονισμός ιστορικού αλλαγών προφίλ
        if (!empty($u['profileUpdateHistory']) && is_array($u['profileUpdateHistory'])) {
            $pdo->prepare("DELETE FROM profile_update_history WHERE user_id = ?")
                ->execute([$u['id']]);

            foreach ($u['profileUpdateHistory'] as $h) {
                $hDate = !empty($h['date'])
                    ? normalizeDateForDb($h['date'])
                    : date('Y-m-d H:i:s');

                $stmtH = $pdo->prepare("INSERT INTO profile_update_history (user_id, action_type, reason, action_date) VALUES (?, ?, ?, ?)");
                $stmtH->execute([
                    $u['id'],
                    $h['status'],
                    $h['reason'] ?? null,
                    $hDate
                ]);
            }
        } else {
            $pdo->prepare("DELETE FROM profile_update_history WHERE user_id = ?")
                ->execute([$u['id']]);
        }
    }

    $pdo->exec("SET FOREIGN_KEY_CHECKS = 1;");
    echo json_encode(["message" => "Συγχρονισμός χρηστών επιτυχής."]);
}
?>