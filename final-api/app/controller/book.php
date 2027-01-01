<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../model/book.php';
require_once __DIR__ . '/../model/category.php';

const BOOK_COVER_MAX_BYTES = 2 * 1024 * 1024;
const BOOK_COVER_ERROR = 'Ảnh bìa phải là jpg, jpeg, png và không quá 2MB.';

function book_cover_dir(): string
{
    return dirname(__DIR__, 2) . '/web/cover';
}

function book_current_year(): int
{
    return (int) (new DateTimeImmutable('now', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y');
}

function normalize_book_isbn(string $raw): string
{
    return str_replace('-', '', trim($raw));
}

function validate_book_input(array $input, ?int $excludeId = null): array
{
    $errors = [];

    // 1. Thể loại
    $rawCategoryId = array_key_exists('category_id', $input) ? $input['category_id'] : '';
    $category = null;
    $categoryId = null;
    if ($rawCategoryId === null || (is_string($rawCategoryId) && trim($rawCategoryId) === '')) {
        $errors['category_id'] = 'Hãy chọn thể loại.';
    } elseif ((!is_int($rawCategoryId) && !is_string($rawCategoryId))
        || filter_var($rawCategoryId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) === false) {
        $errors['category_id'] = 'Thể loại không hợp lệ.';
    } else {
        $categoryId = (int) $rawCategoryId;
        $category = find_category_by_id($categoryId);
        if ($category === null) {
            $errors['category_id'] = 'Thể loại không hợp lệ.';
        }
    }

    // 2. ISBN (không bắt buộc; bỏ dấu gạch ngang rồi kiểm tra 10 hoặc 13 chữ số và không trùng)
    $rawIsbn = array_key_exists('isbn', $input) ? $input['isbn'] : null;
    $isbn = null;
    if ($rawIsbn !== null && $rawIsbn !== '') {
        if (!is_string($rawIsbn)) {
            $errors['isbn'] = 'ISBN phải gồm 10 hoặc 13 chữ số.';
        } else {
            $trimmedIsbn = trim($rawIsbn);
            if ($trimmedIsbn !== '') {
                if (!mb_check_encoding($trimmedIsbn, 'UTF-8')) {
                    $errors['isbn'] = 'ISBN phải gồm 10 hoặc 13 chữ số.';
                } else {
                    $normalizedIsbn = normalize_book_isbn($trimmedIsbn);
                    if (!preg_match('/^(?:\d{10}|\d{13})$/', $normalizedIsbn)) {
                        $errors['isbn'] = 'ISBN phải gồm 10 hoặc 13 chữ số.';
                    } elseif (book_isbn_exists($normalizedIsbn, $excludeId)) {
                        $errors['isbn'] = 'ISBN đã tồn tại.';
                    } else {
                        $isbn = $normalizedIsbn;
                    }
                }
            }
        }
    }

    // 3. Tên sách
    $rawName = array_key_exists('name', $input) ? $input['name'] : '';
    $name = '';
    if (!is_string($rawName)) {
        $errors['name'] = 'Hãy nhập tên sách.';
    } else {
        $trimmedName = trim($rawName);
        if ($trimmedName === '') {
            $errors['name'] = 'Hãy nhập tên sách.';
        } elseif (!mb_check_encoding($trimmedName, 'UTF-8')) {
            $errors['name'] = 'Tên sách không hợp lệ.';
        } else {
            $name = preg_replace('/\s+/u', ' ', $trimmedName) ?? $trimmedName;
            if (mb_strlen($name, 'UTF-8') > 250) {
                $errors['name'] = 'Không nhập quá 250 ký tự.';
            }
        }
    }

    // 4. Tác giả
    $rawAuthor = array_key_exists('author', $input) ? $input['author'] : '';
    $author = '';
    if (!is_string($rawAuthor)) {
        $errors['author'] = 'Hãy nhập tác giả.';
    } else {
        $trimmedAuthor = trim($rawAuthor);
        if ($trimmedAuthor === '') {
            $errors['author'] = 'Hãy nhập tác giả.';
        } elseif (!mb_check_encoding($trimmedAuthor, 'UTF-8')) {
            $errors['author'] = 'Tác giả không hợp lệ.';
        } else {
            $author = preg_replace('/\s+/u', ' ', $trimmedAuthor) ?? $trimmedAuthor;
            if (mb_strlen($author, 'UTF-8') > 250) {
                $errors['author'] = 'Không nhập quá 250 ký tự.';
            }
        }
    }

    // 5. Nhà xuất bản
    $rawPublisher = array_key_exists('publisher', $input) ? $input['publisher'] : null;
    $publisher = null;
    if ($rawPublisher !== null && $rawPublisher !== '') {
        if (!is_string($rawPublisher) || !mb_check_encoding($rawPublisher, 'UTF-8')) {
            $errors['publisher'] = 'Nhà xuất bản không hợp lệ.';
        } else {
            $trimmedPublisher = trim($rawPublisher);
            if ($trimmedPublisher !== '') {
                $publisher = preg_replace('/\s+/u', ' ', $trimmedPublisher) ?? $trimmedPublisher;
                if (mb_strlen($publisher, 'UTF-8') > 100) {
                    $errors['publisher'] = 'Không nhập quá 100 ký tự.';
                }
            }
        }
    }

    // 6. Năm xuất bản (1900 đến năm hiện tại)
    $rawPublishYear = array_key_exists('publish_year', $input) ? $input['publish_year'] : null;
    $publishYear = null;
    if ($rawPublishYear !== null && $rawPublishYear !== '') {
        if (!is_int($rawPublishYear) && !is_string($rawPublishYear)) {
            $errors['publish_year'] = 'Năm xuất bản không hợp lệ.';
        } else {
            $yearStr = is_int($rawPublishYear) ? (string) $rawPublishYear : trim($rawPublishYear);
            if ($yearStr !== '') {
                if (!preg_match('/^\d{4}$/', $yearStr)) {
                    $errors['publish_year'] = 'Năm xuất bản không hợp lệ.';
                } else {
                    $yearVal = (int) $yearStr;
                    if ($yearVal < 1900 || $yearVal > book_current_year()) {
                        $errors['publish_year'] = 'Năm xuất bản không hợp lệ.';
                    } else {
                        $publishYear = $yearVal;
                    }
                }
            }
        }
    }

    // 7. Vị trí kệ
    $rawShelf = array_key_exists('shelf', $input) ? $input['shelf'] : null;
    $shelf = null;
    if ($rawShelf !== null && $rawShelf !== '') {
        if (!is_string($rawShelf) || !mb_check_encoding($rawShelf, 'UTF-8')) {
            $errors['shelf'] = 'Vị trí kệ không hợp lệ.';
        } else {
            $trimmedShelf = trim($rawShelf);
            if ($trimmedShelf !== '') {
                $shelf = $trimmedShelf;
                if (mb_strlen($shelf, 'UTF-8') > 20) {
                    $errors['shelf'] = 'Không nhập quá 20 ký tự.';
                }
            }
        }
    }

    // 8. Số lượng (bắt buộc, số nguyên 1-999)
    $rawQuantity = array_key_exists('quantity', $input) ? $input['quantity'] : '';
    $quantity = null;
    if (!is_string($rawQuantity) && !is_int($rawQuantity)) {
        $errors['quantity'] = 'Số lượng phải là số nguyên từ 1 đến 999.';
    } else {
        $qtyStr = is_int($rawQuantity) ? (string) $rawQuantity : trim($rawQuantity);
        if ($qtyStr === '') {
            $errors['quantity'] = 'Hãy nhập số lượng.';
        } elseif (!preg_match('/^\d+$/', $qtyStr)) {
            $errors['quantity'] = 'Số lượng phải là số nguyên từ 1 đến 999.';
        } else {
            $qtyVal = (int) $qtyStr;
            if ($qtyVal < 1 || $qtyVal > 999) {
                $errors['quantity'] = 'Số lượng phải là số nguyên từ 1 đến 999.';
            } else {
                $quantity = $qtyVal;
            }
        }
    }

    // 9. Ảnh bìa (tên tệp đã lưu hợp lệ trong web/cover)
    $rawCover = array_key_exists('cover', $input) ? $input['cover'] : null;
    $cover = null;
    if ($rawCover !== null && $rawCover !== '') {
        if (!is_string($rawCover)) {
            $errors['cover'] = BOOK_COVER_ERROR;
        } else {
            $trimmedCover = trim($rawCover);
            if ($trimmedCover !== '') {
                $ext = strtolower(pathinfo($trimmedCover, PATHINFO_EXTENSION));
                $coverPath = book_cover_dir() . '/' . $trimmedCover;
                if (mb_strlen($trimmedCover, 'UTF-8') > 250
                    || !preg_match('/^[a-zA-Z0-9._-]+$/', $trimmedCover)
                    || str_contains($trimmedCover, '..')
                    || !in_array($ext, ['jpg', 'jpeg', 'png'], true)
                    || !is_file($coverPath)) {
                    $errors['cover'] = BOOK_COVER_ERROR;
                } elseif (book_cover_exists($trimmedCover, $excludeId)) {
                    $errors['cover'] = 'Ảnh bìa đã được sử dụng cho đầu sách khác.';
                } else {
                    $cover = $trimmedCover;
                }
            }
        }
    }

    // 10. Mô tả (không bắt buộc, tối đa 2000 ký tự)
    $rawDescription = array_key_exists('description', $input) ? $input['description'] : null;
    $description = null;
    if ($rawDescription !== null && $rawDescription !== '') {
        if (!is_string($rawDescription) || !mb_check_encoding($rawDescription, 'UTF-8')) {
            $errors['description'] = 'Mô tả không hợp lệ.';
        } else {
            $trimmedDesc = trim($rawDescription);
            if ($trimmedDesc !== '') {
                if (mb_strlen($trimmedDesc, 'UTF-8') > 2000) {
                    $errors['description'] = 'Không nhập quá 2000 ký tự.';
                } else {
                    $description = $trimmedDesc;
                }
            }
        }
    }

    if ($errors !== []) {
        throw new ApiException(422, 'Dữ liệu sách chưa hợp lệ.', $errors);
    }

    return [
        'category_id' => $categoryId,
        'category_code' => $category['code'],
        'category_name' => $category['name'],
        'isbn' => $isbn,
        'name' => $name,
        'author' => $author,
        'publisher' => $publisher,
        'publish_year' => $publishYear,
        'shelf' => $shelf,
        'quantity' => $quantity,
        'cover' => $cover,
        'cover_url' => $cover !== null ? '/web/cover/' . rawurlencode($cover) : null,
        'description' => $description,
    ];
}

function book_create_controller(array $input, bool $validateOnly): array
{
    $validated = validate_book_input($input);
    if ($validateOnly) {
        return $validated;
    }

    try {
        return create_book($validated);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            if ($validated['isbn'] !== null && book_isbn_exists($validated['isbn'])) {
                throw new ApiException(422, 'Dữ liệu sách chưa hợp lệ.', [
                    'isbn' => 'ISBN đã tồn tại.',
                ]);
            }
            if (find_category_by_id($validated['category_id']) === null) {
                throw new ApiException(422, 'Dữ liệu sách chưa hợp lệ.', [
                    'category_id' => 'Thể loại không hợp lệ.',
                ]);
            }
            throw new ApiException(422, 'Dữ liệu sách chưa hợp lệ.', [
                'isbn' => 'ISBN đã tồn tại.',
            ]);
        }
        throw $e;
    }
}

function book_cover_upload_controller(array $files, bool $validateOnly = false): array
{
    if (!isset($files['cover']) || !is_array($files['cover'])) {
        throw new ApiException(422, BOOK_COVER_ERROR, ['cover' => BOOK_COVER_ERROR]);
    }

    $file = $files['cover'];
    $uploadError = $file['error'] ?? UPLOAD_ERR_NO_FILE;
    if ($uploadError !== UPLOAD_ERR_OK) {
        throw new ApiException(422, BOOK_COVER_ERROR, ['cover' => BOOK_COVER_ERROR]);
    }

    $size = (int) ($file['size'] ?? 0);
    $tmpPath = (string) ($file['tmp_name'] ?? '');
    $originalName = (string) ($file['name'] ?? '');
    if ($size <= 0 || $size > BOOK_COVER_MAX_BYTES || $tmpPath === '' || !is_uploaded_file($tmpPath)) {
        throw new ApiException(422, BOOK_COVER_ERROR, ['cover' => BOOK_COVER_ERROR]);
    }

    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png'], true)) {
        throw new ApiException(422, BOOK_COVER_ERROR, ['cover' => BOOK_COVER_ERROR]);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($tmpPath);
    $imageInfo = @getimagesize($tmpPath);
    $imageType = is_array($imageInfo) ? ($imageInfo[2] ?? null) : null;

    $validJpeg = ($mime === 'image/jpeg' && $imageType === IMAGETYPE_JPEG && in_array($ext, ['jpg', 'jpeg'], true));
    $validPng = ($mime === 'image/png' && $imageType === IMAGETYPE_PNG && $ext === 'png');
    if (!$validJpeg && !$validPng) {
        throw new ApiException(422, BOOK_COVER_ERROR, ['cover' => BOOK_COVER_ERROR]);
    }

    if ($validateOnly) {
        return ['valid' => true];
    }

    $dir = book_cover_dir();
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Không thể tạo thư mục lưu ảnh bìa.');
    }

    $safeExt = $validPng ? 'png' : ($ext === 'jpeg' ? 'jpeg' : 'jpg');
    $filename = 'cover_' . bin2hex(random_bytes(8)) . '.' . $safeExt;
    $targetPath = $dir . '/' . $filename;
    if (!move_uploaded_file($tmpPath, $targetPath)) {
        throw new RuntimeException('Không thể lưu tệp ảnh bìa.');
    }

    return [
        'filename' => $filename,
        'url' => '/web/cover/' . rawurlencode($filename),
    ];
}

function book_cover_delete_unused_controller(mixed $rawFilename): array
{
    if (!is_string($rawFilename)) {
        throw new ApiException(422, 'Tên tệp ảnh bìa không hợp lệ.', ['filename' => 'Tên tệp không hợp lệ.']);
    }
    $filename = trim($rawFilename);
    $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    if ($filename === ''
        || mb_strlen($filename, 'UTF-8') > 250
        || !preg_match('/^cover_[a-f0-9]+\.(?:jpg|jpeg|png)$/', $filename)
        || !in_array($ext, ['jpg', 'jpeg', 'png'], true)) {
        throw new ApiException(422, 'Tên tệp ảnh bìa không hợp lệ.', ['filename' => 'Tên tệp không hợp lệ.']);
    }

    if (book_cover_exists($filename)) {
        throw new ApiException(409, 'Ảnh bìa đang được sử dụng, không thể xóa.', [
            'filename' => 'Ảnh bìa đang được sử dụng.',
        ]);
    }

    $path = book_cover_dir() . '/' . $filename;
    if (is_file($path)) {
        @unlink($path);
    }

    return ['filename' => $filename, 'deleted' => true];
}

function parse_book_status_filter(array $query): string
{
    $raw = $query['status'] ?? '';
    $tokens = [];

    if (is_array($raw)) {
        foreach ($raw as $item) {
            if (!is_string($item)) {
                throw new ApiException(422, 'Bộ lọc tình trạng không hợp lệ.', [
                    'status' => 'Tình trạng chỉ nhận available hoặc out_of_stock.',
                ]);
            }
            $trimmed = trim($item);
            if ($trimmed !== '') {
                $tokens[] = $trimmed;
            }
        }
    } elseif (is_string($raw)) {
        foreach (explode(',', $raw) as $part) {
            $trimmed = trim($part);
            if ($trimmed !== '') {
                $tokens[] = $trimmed;
            }
        }
    } else {
        throw new ApiException(422, 'Bộ lọc tình trạng không hợp lệ.', [
            'status' => 'Tình trạng chỉ nhận available hoặc out_of_stock.',
        ]);
    }

    $tokens = array_values(array_unique($tokens));
    foreach ($tokens as $token) {
        if (!in_array($token, ['all', 'available', 'out_of_stock'], true)) {
            throw new ApiException(422, 'Bộ lọc tình trạng không hợp lệ.', [
                'status' => 'Tình trạng chỉ nhận available hoặc out_of_stock.',
            ]);
        }
    }

    if ($tokens === [] || in_array('all', $tokens, true) || count($tokens) >= 2) {
        return 'all';
    }

    return $tokens[0];
}

function book_list_controller(array $query): array
{
    $categoryId = null;
    if (array_key_exists('category_id', $query) && $query['category_id'] !== '' && $query['category_id'] !== null) {
        $categoryId = positive_integer($query['category_id'], 'category_id');
    }

    $keyword = search_keyword($query);
    $status = parse_book_status_filter($query);
    $page = positive_integer($query['page'] ?? 1, 'page');
    $rawLimit = $query['limit'] ?? 10;
    $limit = positive_integer($rawLimit, 'limit');
    if (!in_array($limit, [10, 20], true)) {
        $limit = 10;
    }

    $filters = [
        'category_id' => $categoryId,
        'q' => $keyword,
        'status' => $status,
    ];

    $total = count_books($filters);
    $totalPages = $total > 0 ? (int) ceil($total / $limit) : 1;
    if ($page > $totalPages) {
        $page = $totalPages;
    }
    $offset = ($page - 1) * $limit;

    return [
        'items' => list_books($filters, $limit, $offset),
        'total' => $total,
        'page' => $page,
        'limit' => $limit,
        'total_pages' => $totalPages,
        'filters' => $filters,
    ];
}
