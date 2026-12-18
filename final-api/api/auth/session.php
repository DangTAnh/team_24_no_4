<?php
declare(strict_types=1);

require_once __DIR__ . '/../../helpers/auth.php';

start_auth_session();
$method = require_method(['GET', 'POST', 'DELETE']);

if ($method === 'GET') {
    json_response(true, '', ['user' => current_user()]);
}

if ($method === 'DELETE') {
    logout();
    json_response(true, 'Đã đăng xuất.');
}

$body = read_json_body();
$login = is_string($body['login'] ?? null) ? trim($body['login']) : '';
$password = is_string($body['password'] ?? null) ? $body['password'] : '';
$errors = [];
if (mb_strlen($login) < 4) {
    $errors['login'] = 'Nhập tài khoản có ít nhất 4 ký tự.';
}
if (mb_strlen($password) < 6) {
    $errors['password'] = 'Nhập mật khẩu có ít nhất 6 ký tự.';
}
if ($errors) {
    throw new ApiException(422, 'Vui lòng kiểm tra thông tin đăng nhập.', $errors);
}

$account = authenticate($login, $password);
$account['logged_in_at'] = date('Y-m-d H:i');
session_regenerate_id(true);
$_SESSION = [$account['role'] => $account];
json_response(true, 'Đăng nhập thành công.', ['user' => $account]);
