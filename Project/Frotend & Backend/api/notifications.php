<?php
require_once 'config.php';
if ($_SERVER['REQUEST_METHOD'] === 'PUT') {
    $pdo->prepare("UPDATE notifications SET is_read = true WHERE id = ?")->execute([$_GET['id']]);
    echo json_encode(["message" => "OK"]);
}
?>
