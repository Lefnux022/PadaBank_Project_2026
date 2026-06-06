<?php
require_once 'config.php';

$action = $_GET['action'] ?? '';
$data = json_decode(file_get_contents("php://input"), true);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query("SELECT tax_id FROM teiresias");
    echo json_encode(array_map(function($r) { return $r['tax_id']; }, $stmt->fetchAll()));
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if ($action === 'sync') {
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 0;");
        $pdo->query("DELETE FROM teiresias");
        if (is_array($data) && !empty($data)) {
            $stmt = $pdo->prepare("INSERT IGNORE INTO teiresias (tax_id) VALUES (?)");
            foreach ($data as $taxId) {
                if (!empty($taxId)) {
                    $stmt->execute([$taxId]);
                }
            }
        }
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 1;");
        echo json_encode(["message" => "Η λίστα συγχρονίστηκε."]);
    } else {
        if (isset($data['action']) && $data['action'] === 'add') {
            $pdo->prepare("INSERT IGNORE INTO teiresias (tax_id) VALUES (?)")->execute([$data['taxId']]);
        } else if (isset($data['action'])) {
            $pdo->prepare("DELETE FROM teiresias WHERE tax_id = ?")->execute([$data['taxId']]);
        }
        echo json_encode(["message" => "Η λίστα ενημερώθηκε."]);
    }
}
?>
