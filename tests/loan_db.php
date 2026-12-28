<?php
declare(strict_types=1);

/*
 * Tiến trình phụ của loan_api.mjs và loan_concurrency.mjs: đọc từng dòng JSON từ stdin,
 * chạy trên database thử rồi trả một dòng JSON. Giữ một kết nối suốt phiên nên giữ khóa được.
 */

require_once __DIR__ . '/../final-api/app/common/db.php';

if (!str_ends_with((string) getenv('DB_NAME'), '_test')) {
    fwrite(STDERR, "Dừng: DB_NAME phải là database thử (kết thúc bằng _test).\n");
    exit(2);
}

$db = db();
while (($line = fgets(STDIN)) !== false) {
    $command = json_decode($line, true, 512, JSON_THROW_ON_ERROR);
    try {
        $rows = [];
        if ($command['op'] === 'query') {
            $statement = $db->prepare($command['sql']);
            $statement->execute($command['params']);
            $rows = $statement->fetchAll();
        } elseif ($command['op'] === 'exec') {
            $db->exec($command['sql']);
        } else {
            // Chạy cả tệp SQL; nextRowset() làm lộ lỗi của các câu phía sau.
            $db->setAttribute(PDO::ATTR_EMULATE_PREPARES, true);
            $statement = $db->query((string) file_get_contents($command['file']));
            while ($statement->nextRowset()) {
            }
            $statement->closeCursor();
            $db->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
        }
        $reply = ['ok' => true, 'rows' => $rows];
    } catch (PDOException $exception) {
        $reply = ['ok' => false, 'code' => $exception->errorInfo[1] ?? null, 'message' => $exception->getMessage()];
    }
    echo json_encode($reply, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), "\n";
    fflush(STDOUT);
}
