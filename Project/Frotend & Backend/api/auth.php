<?php
require_once 'config.php';

$action = $_GET['action'] ?? '';
$data = json_decode(file_get_contents("php://input"), true);

if ($action === 'register' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        // Έλεγχος αν υπάρχει ήδη
        $stmt = $pdo->prepare("SELECT id FROM users WHERE username = ? OR email = ? OR tax_id = ?");
        $stmt->execute([$data['username'], $data['email'], $data['taxId']]);
        if ($stmt->rowCount() > 0) {
            http_response_code(400);
            echo json_encode(["error" => "Το username, το email ή το ΑΦΜ χρησιμοποιείται ήδη."]);
            exit();
        }

        $sql = "INSERT INTO users (id, client_code, username, password, email, first_name, last_name, tax_id, role, phone, address, job, income, id_type, id_number, id_date, id_expiry, id_authority, birth_date, signature, specialty, assigned_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([
            $data['id'], $data['clientCode'] ?? null, $data['username'], $data['password'], $data['email'],
            $data['firstName'], $data['lastName'], $data['taxId'], $data['role'], $data['phone'],
            $data['address'] ?? null, $data['job'] ?? null, $data['income'] ?? 0, $data['idType'] ?? 'identity',
            $data['idNumber'] ?? null, $data['idDate'] ?? null, $data['idExpiry'] ?? null, $data['idAuthority'] ?? null,
            $data['birthDate'] ?? null, $data['signature'] ?? null, $data['specialty'] ?? null, $data['assignedAdminId'] ?? null
        ]);

        http_response_code(201);
        echo json_encode(["message" => "Ο λογαριασμός δημιουργήθηκε επιτυχώς!", "user" => $data]);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(["error" => "Σφάλμα εγγραφής: " . $e->getMessage()]);
    }
} elseif ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        $stmt = $pdo->prepare("SELECT * FROM users WHERE (username = ? OR email = ?) AND password = ?");
        $stmt->execute([$data['username'], $data['username'], $data['password']]);
        $user = $stmt->fetch();

        if (!$user) {
            http_response_code(401);
            echo json_encode(["error" => "Λάθος στοιχεία. Ελέγξτε το username και τον κωδικό σας."]);
            exit();
        }

        if ($user['role'] !== $data['role']) {
            http_response_code(403);
            echo json_encode(["error" => "Ο λογαριασμός σας δεν αντιστοιχεί στον επιλεγμένο ρόλο."]);
            exit();
        }

        // Μετατροπή ονομάτων πεδίων από snake_case σε camelCase για το JS Frontend
        $formattedUser = [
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

        // Φόρτωση ειδοποιήσεων
        $stmtNotif = $pdo->prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC");
        $stmtNotif->execute([$user['id']]);
        $formattedUser['notifications'] = array_map(function($n) {
            return ["id" => $n['id'], "message" => $n['message'], "type" => $n['type'], "date" => $n['created_at'], "read" => (bool)$n['is_read']];
        }, $stmtNotif->fetchAll());

        // Φόρτωση εκκρεμούς αιτήματος προφίλ
        $stmtPend = $pdo->prepare("SELECT * FROM pending_profile_updates WHERE user_id = ?");
        $stmtPend->execute([$user['id']]);
        $pend = $stmtPend->fetch();
        if ($pend) {
            $formattedUser['pendingProfileUpdate'] = [
                "firstName" => $pend['first_name'], "lastName" => $pend['last_name'], "taxId" => $pend['tax_id'],
                "birthDate" => $pend['birth_date'], "idNumber" => $pend['id_number'], "idAuthority" => $pend['id_authority'],
                "idDate" => $pend['id_date'], "idExpiry" => $pend['id_expiry'], "address" => $pend['address'],
                "phone" => $pend['phone'], "job" => $pend['job'], "income" => (float)$pend['income'],
                "status" => $pend['status'], "dataVerified" => (bool)$pend['data_verified'], "requestDate" => $pend['request_date']
            ];
        }

        // Φόρτωση ιστορικού αλλαγών προφίλ
        $stmtHist = $pdo->prepare("SELECT * FROM profile_update_history WHERE user_id = ? ORDER BY action_date DESC");
        $stmtHist->execute([$user['id']]);
        $formattedUser['profileUpdateHistory'] = array_map(function($h) {
            return [
                "date" => $h['action_date'],
                "status" => $h['action_type'],
                "reason" => $h['reason']
            ];
        }, $stmtHist->fetchAll());

        echo json_encode(["message" => "Επιτυχής σύνδεση!", "user" => $formattedUser]);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(["error" => "Σφάλμα εισόδου: " . $e->getMessage()]);
    }
}
?>
