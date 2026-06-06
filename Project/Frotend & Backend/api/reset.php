<?php
require_once 'config.php';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 0");
        $pdo->exec("DELETE FROM notifications");
        $pdo->exec("DELETE FROM payment_history");
        $pdo->exec("DELETE FROM installments");
        $pdo->exec("DELETE FROM loans");
        $pdo->exec("DELETE FROM profile_update_history");
        $pdo->exec("DELETE FROM pending_profile_updates");
        $pdo->exec("DELETE FROM users");
        $pdo->exec("DELETE FROM teiresias");
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");
        $pdo->exec("INSERT IGNORE INTO teiresias (tax_id) VALUES ('123456789'), ('555666777'), ('999888777'), ('111222333'), ('000000000')");
        echo json_encode(["message" => "Το σύστημα εκκαθαρίστηκε."]);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(["error" => $e->getMessage()]);
    }
}
?>
