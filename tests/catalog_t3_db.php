<?php
declare(strict_types=1);

// Helper quản lý dữ liệu kiểm thử cục bộ cho tests/catalog_t3_api.mjs và catalog_t3.spec.mjs.
require_once __DIR__ . '/../final-api/app/common/db.php';

$command = $argv[1] ?? '';

if ($command === 'insert-loan') {
    $bookId = (int) ($argv[2] ?? 0);
    $userId = (int) ($argv[3] ?? 13001);
    $borrowedDate = (string) ($argv[4] ?? '2026-01-01');
    $returnPlanDate = (string) ($argv[5] ?? '2026-01-15');
    $lendAdminId = (int) ($argv[6] ?? 1);

    if ($bookId < 1) {
        fwrite(STDERR, "book_id must be positive\n");
        exit(1);
    }

    $stmt = db()->prepare(
        'INSERT INTO book_transactions (book_id, user_id, borrowed_date, return_plan_date, return_actual_date, renew_count, lend_admin_id, return_admin_id, description)
         VALUES (:book_id, :user_id, :borrowed_date, :return_plan_date, NULL, 0, :lend_admin_id, NULL, :description)'
    );
    $stmt->execute([
        ':book_id' => $bookId,
        ':user_id' => $userId,
        ':borrowed_date' => $borrowedDate,
        ':return_plan_date' => $returnPlanDate,
        ':lend_admin_id' => $lendAdminId,
        ':description' => 'T3 automated stock test loan',
    ]);
    echo (int) db()->lastInsertId() . "\n";
    exit(0);
}

if ($command === 'cleanup') {
    $parseIds = static function (?string $raw): array {
        if ($raw === null || trim($raw) === '' || $raw === '-') {
            return [];
        }
        $ids = [];
        foreach (explode(',', $raw) as $part) {
            $n = (int) trim($part);
            if ($n > 0) {
                $ids[] = $n;
            }
        }
        return array_values(array_unique($ids));
    };

    $loanIds = $parseIds($argv[2] ?? null);
    $bookIds = $parseIds($argv[3] ?? null);
    $categoryIds = $parseIds($argv[4] ?? null);

    $pdo = db();
    if ($loanIds !== []) {
        $placeholders = implode(',', array_fill(0, count($loanIds), '?'));
        $pdo->prepare("DELETE FROM book_transactions WHERE id IN ({$placeholders})")->execute($loanIds);
    }
    if ($bookIds !== []) {
        $placeholders = implode(',', array_fill(0, count($bookIds), '?'));
        $pdo->prepare("DELETE FROM book_transactions WHERE book_id IN ({$placeholders})")->execute($bookIds);
        $pdo->prepare("DELETE FROM books WHERE id IN ({$placeholders})")->execute($bookIds);
    }
    if ($categoryIds !== []) {
        $placeholders = implode(',', array_fill(0, count($categoryIds), '?'));
        $pdo->prepare("DELETE FROM categories WHERE id IN ({$placeholders})")->execute($categoryIds);
    }
    exit(0);
}

fwrite(STDERR, "Usage: php tests/catalog_t3_db.php <insert-loan|cleanup> ...\n");
exit(1);
