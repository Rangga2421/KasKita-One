
# =========================================================
# KASKITA ONE
# APLIKASI PENGELOLAAN KAS KELOMPOK
# =========================================================


# =========================================================
# 01. IMPORT LIBRARY
# =========================================================

from pathlib import Path
from functools import wraps
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import secrets
import string
import threading
import webbrowser
import time
import uuid
import hashlib

from flask import Flask, jsonify, render_template, request, session
from werkzeug.utils import secure_filename

from penyimpanan import (
    Database,
    make_password_hash,
    verify_password_hash
)


# =========================================================
# 02. KONFIGURASI APLIKASI
# =========================================================

BASE = Path(__file__).parent

app = Flask(__name__)
UPLOAD_QRIS = Path(__file__).parent / 'static' / 'uploads' / 'qris'
UPLOAD_QRIS.mkdir(parents=True, exist_ok=True)

ALLOWED_QRIS_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.webp'}
MAX_QRIS_SIZE = 5 * 1024 * 1024
UPLOAD_PROOFS = BASE / 'static' / 'uploads' / 'proofs'
UPLOAD_PROOFS.mkdir(parents=True, exist_ok=True)

ALLOWED_PROOF_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.webp'}
MAX_PROOF_SIZE = 5 * 1024 * 1024
app.secret_key = secrets.token_hex(32)

app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE='Lax'
)

db = Database(BASE / 'data' / 'kaskita.db')

WIB = ZoneInfo('Asia/Jakarta')

def normalize_phone(phone):
    phone = ''.join(
        ch for ch in str(phone)
        if ch.isdigit()
    )

    if phone.startswith('0'):
        phone = '62' + phone[1:]

    return phone
def hash_otp(code):
    return hashlib.sha256(code.encode()).hexdigest()


# =========================================================
# 03. HELPER DAN FUNGSI PENDUKUNG
# =========================================================

def api_error(message, status=400):
    return jsonify({'error': message}), status


def payload():
    if request.is_json:
        return request.get_json(silent=True) or {}

    return request.form.to_dict()


def current_user():
    return db.user_by_id(session.get('uid')) if session.get('uid') else None


def current_space():
    uid = session.get('uid')
    sid = session.get('space_id')

    return db.space_for_user(uid, sid) if uid and sid else None


def new_code():
    while True:
        code = ''.join(
            secrets.choice(string.ascii_uppercase + string.digits)
            for _ in range(7)
        )

        if not db.code_exists(code):
            return code


# =========================================================
# 04. DECORATOR AUTENTIKASI DAN HAK AKSES
# =========================================================

def login_required(fn):
    @wraps(fn)
    def w(*a, **k):
        if not current_user():
            return api_error('Silakan login kembali.', 401)

        return fn(*a, **k)

    return w


def space_required(fn):
    @wraps(fn)
    @login_required
    def w(*a, **k):
        if not current_space():
            return api_error('Pilih ruang kas terlebih dahulu.', 409)

        return fn(*a, **k)

    return w


def admin_required(fn):
    @wraps(fn)
    @space_required
    def w(*a, **k):
        if current_space()['role'] != 'Bendahara':
            return api_error('Akses khusus bendahara.', 403)

        return fn(*a, **k)

    return w


# =========================================================
# 05. HALAMAN UTAMA DAN SESSION
# =========================================================

@app.get('/')
def index():
    return render_template('index.html')


@app.get('/api/session')
def api_session():
    user = current_user()

    if not user:
        return jsonify({'authenticated': False})

    spaces = db.user_spaces(user['id'])

    return jsonify({
        'authenticated': True,
                'user': {
            'id': user['id'],
            'name': user['name'],
            'username': user['username'],
            'whatsapp_phone': user.get('whatsapp_phone'),
            'whatsapp_verified': user.get('whatsapp_verified', 0)
        },
        'spaces': spaces,
        'active_space': current_space(),
        'timezone': 'Asia/Jakarta'
    })


# =========================================================
# 06. AUTENTIKASI PENGGUNA
# =========================================================

@app.post('/api/register')
def register():
    p = payload()

    name = str(p.get('name', '')).strip()
    username = str(p.get('username', '')).strip().lower()
    password = str(p.get('password', ''))

    if not name or len(username) < 3 or len(password) < 6:
        return api_error(
            'Nama wajib diisi, username minimal 3 karakter, '
            'password minimal 6 karakter.'
        )

    try:
        uid = db.create_user(
            name,
            username,
            make_password_hash(password)
        )
    except ValueError as e:
        return api_error(str(e))

    session.clear()
    session['uid'] = uid

    return jsonify({'ok': True})


@app.post('/api/login')
def login():
    p = payload()

    user = db.user_by_username(
        str(p.get('username', '')).strip().lower()
    )

    if not user or not verify_password_hash(
        user['password_hash'],
        str(p.get('password', ''))
    ):
        return api_error('Username atau password tidak sesuai.', 401)

    session.clear()
    session['uid'] = user['id']

    spaces = db.user_spaces(user['id'])

    if len(spaces) == 1:
        session['space_id'] = spaces[0]['id']

    return jsonify({
        'ok': True,
        'spaces': spaces
    })


@app.post('/api/logout')
def logout():
    session.clear()

    return jsonify({'ok': True})


@app.post('/api/account/change-username')
@login_required
def change_username():
    user = current_user()
    p = payload()

    new_username = str(p.get('new_username', '')).strip().lower()
    password = str(p.get('password', ''))

    if not 3 <= len(new_username) <= 30:
        return api_error('Username harus 3–30 karakter.')

    if not new_username.replace('_', '').isalnum():
        return api_error(
            'Username hanya boleh berisi huruf, angka, dan underscore.'
        )

    if not verify_password_hash(
        user['password_hash'],
        password
    ):
        return api_error('Password saat ini salah.')

    try:
        db.update_username(
            user['id'],
            new_username
        )
    except ValueError as e:
        return api_error(str(e))

    return jsonify({
        'ok': True,
        'username': new_username,
        'message': 'Username berhasil diubah.'
    })


@app.post('/api/whatsapp/request')
def request_whatsapp_verification():
    user = current_user()

    if not user:
        return api_error('Silakan login terlebih dahulu.', 401)

    p = payload()
    phone = normalize_phone(p.get('phone', ''))

    if not phone.startswith('62') or not 10 <= len(phone) <= 15:
        return api_error(
            'Masukkan nomor WhatsApp Indonesia yang valid.'
        )

    try:
        db.set_user_whatsapp(user['id'], phone)

        db.create_whatsapp_otp(
            user['id'],
            'phone_verify',
            hash_otp('1234'),
            phone
        )
    except ValueError as e:
        return api_error(str(e))

    return jsonify({
        'ok': True,
        'phone': '*' * max(0, len(phone) - 4) + phone[-4:],
        'prototype_otp': '1234',
        'message': 'OTP simulasi berhasil dibuat.'
    })


@app.post('/api/whatsapp/verify')
def verify_whatsapp_number():
    user = current_user()

    if not user:
        return api_error('Silakan login terlebih dahulu.', 401)

    p = payload()
    otp = str(p.get('otp', '')).strip()

    verified_phone = db.consume_whatsapp_otp(
        user['id'],
        'phone_verify',
        hash_otp(otp)
    )

    if not verified_phone:
        return api_error('OTP salah atau sudah kedaluwarsa.')

    db.verify_user_whatsapp(
        user['id'],
        verified_phone
    )

    return jsonify({
        'ok': True,
        'message': 'Nomor WhatsApp berhasil diverifikasi.'
    })


@app.post('/api/forgot-password/request')
def forgot_password_request():
    p = payload()
    username = str(p.get('username', '')).strip().lower()

    user = db.user_by_username(username)

    if (
        not user
        or not user.get('whatsapp_phone')
        or user.get('whatsapp_verified') != 1
    ):
        return api_error(
            'Akun tidak ditemukan atau nomor WhatsApp belum terverifikasi.'
        )

    try:
        db.create_whatsapp_otp(
            user['id'],
            'password_reset',
            hash_otp('1234'),
            user['whatsapp_phone']
        )
    except ValueError as e:
        return api_error(str(e))

    phone = user['whatsapp_phone']
    masked_phone = '*' * max(0, len(phone) - 4) + phone[-4:]

    return jsonify({
        'ok': True,
        'message': 'OTP simulasi berhasil dibuat.',
        'phone': masked_phone,
        'prototype_otp': '1234'
    })


@app.post('/api/forgot-password/reset')
def forgot_password_reset():
    p = payload()

    username = str(p.get('username', '')).strip().lower()
    otp = str(p.get('otp', '')).strip()
    new_password = str(p.get('new_password', ''))

    if len(new_password) < 6:
        return api_error('Password baru minimal 6 karakter.')

    user = db.user_by_username(username)

    if not user:
        return api_error('Permintaan reset password tidak valid.')

    verified_phone = db.consume_whatsapp_otp(
        user['id'],
        'password_reset',
        hash_otp(otp)
    )

    if (
        not verified_phone
        or verified_phone != user.get('whatsapp_phone')
        or user.get('whatsapp_verified') != 1
    ):
        return api_error('OTP salah, kedaluwarsa, atau tidak valid.')

    db.update_user_password(
        user['id'],
        make_password_hash(new_password)
    )

    session.clear()

    return jsonify({
        'ok': True,
        'message': 'Password berhasil diubah. Silakan login kembali.'
    })



# =========================================================
# 07. MANAJEMEN RUANG KAS
# =========================================================

@app.post('/api/spaces')
@login_required
def create_space():
    p = payload()

    name = str(p.get('name', '')).strip()
    kind = str(p.get('kind', 'Lainnya')).strip()
    desc = str(p.get('description', '')).strip()

    if len(name) < 2:
        return api_error('Nama ruang kas minimal 2 karakter.')

    sid = db.create_space(
        current_user()['id'],
        name,
        kind,
        desc,
        new_code()
    )

    session['space_id'] = sid

    # Menambahkan metode pembayaran awal
    methods = p.get('payment_methods') or []

    for m in methods:
        if str(m.get('name', '')).strip():
            db.add_payment_method(
                sid,
                str(m['name']).strip(),
                str(m.get('type', 'Lainnya')),
                str(m.get('details', '')).strip(),
                str(m.get('account_name', '')).strip()
            )

    # Mengatur iuran bulanan awal
    if p.get('monthly_amount'):
        try:
            db.configure_monthly(
                sid,
                float(p['monthly_amount']),
                str(
                    p.get('monthly_description') or 'Iuran Kas Bulanan'
                ).strip(),
                1
            )
        except (TypeError, ValueError):
            pass

    return jsonify({
        'ok': True,
        'space': current_space()
    })


@app.post('/api/spaces/join')
@login_required
def join_space():
    space = db.space_by_code(
        str(payload().get('code', '')).strip().upper()
    )

    if not space:
        return api_error('Kode undangan tidak ditemukan.')

    try:
        db.add_member(
            space['id'],
            current_user()['id'],
            'Anggota'
        )
    except ValueError as e:
        return api_error(str(e))

    session['space_id'] = space['id']

    return jsonify({
        'ok': True,
        'space': current_space()
    })


@app.post('/api/spaces/select')
@login_required
def select_space():
    sid = str(payload().get('space_id', ''))

    s = db.space_for_user(
        current_user()['id'],
        sid
    )

    if not s:
        return api_error('Kamu bukan anggota ruang kas ini.', 403)

    session['space_id'] = sid

    return jsonify({
        'ok': True,
        'space': s
    })


@app.delete('/api/spaces/<sid>')
@login_required
def delete_space(sid):
    user = current_user()

    try:
        db.delete_empty_space(
            sid,
            user['id']
        )
    except ValueError as e:
        return api_error(str(e))

    if session.get('space_id') == sid:
        session.pop('space_id', None)

    return jsonify({
        'ok': True,
        'message': 'Ruang kas berhasil dihapus.'
    })



# =========================================================
# 08. DATA DAN DASHBOARD
# =========================================================


@app.get('/api/data')
@space_required
def data():
    s = current_space()

    rows = db.space_data(s['id'])
    tx = rows['transactions']

    income = sum(
        float(x['amount'])
        for x in tx
        if x['kind'] == 'Pemasukan'
        and x['status'] == 'Terverifikasi'
    )

    expense = sum(
        float(x['amount'])
        for x in tx
        if x['kind'] == 'Pengeluaran'
        and x['status'] == 'Terverifikasi'
    )

    report = {
        'pemasukan': income,
        'pengeluaran': expense,
        'saldo': income - expense
    }

    members = rows['members']
    bills = rows['bills']
    transactions = tx

    stats = {
        'members': len(members),
        'unpaid': sum(x['status'] != 'Lunas' for x in bills),
        'pending': sum(
            x['status'] == 'Menunggu Verifikasi'
            for x in tx
        )
    }

    if s['role'] != 'Bendahara':
        uid = current_user()['id']

        members = [
            m for m in members
            if m['id'] == uid
        ]

        bills = [
            b for b in bills
            if b['user_id'] == uid
        ]

        stats = {
            'members': 1,
            'unpaid': sum(
                x['status'] != 'Lunas'
                for x in bills
            ),
            'pending': sum(
                x['status'] == 'Menunggu Verifikasi'
                for x in tx
                if x['user_id'] == uid
            )
        }

    return jsonify({
        'space': s,
        'members': members,
        'bills': bills,
        'transactions': transactions,
        'expenses': rows['expenses'],
        'payment_methods': rows['payment_methods'],
        'report': report,
        'stats': stats
    })



# =========================================================
# 09. MANAJEMEN ANGGOTA
# =========================================================

@app.post('/api/members')
@admin_required
def add_member():
    username = str(
        payload().get('username', '')
    ).strip().lower()

    if len(username) < 3:
        return api_error(
            'Masukkan username akun yang sudah terdaftar.'
        )

    user = db.user_by_username(username)

    if not user:
        return api_error(
            'Username belum terdaftar. '
            'Minta pengguna membuat akun KasKita One terlebih dahulu.'
        )

    try:
        db.add_member(
            current_space()['id'],
            user['id'],
            'Anggota'
        )
    except ValueError as e:
        return api_error(str(e))

    return jsonify({
        'ok': True,
        'member': {
            'id': user['id'],
            'name': user['name'],
            'username': user['username']
        }
    })


@app.delete('/api/members/<uid>')
@admin_required
def remove_member(uid):
    if uid == current_user()['id']:
        return api_error(
            'Bendahara tidak bisa menghapus dirinya sendiri.'
        )

    db.remove_member(
        current_space()['id'],
        uid
    )

    return jsonify({'ok': True})


# =========================================================
# 10. METODE PEMBAYARAN
# =========================================================


@app.post('/api/payment-methods')
@admin_required
def add_payment_method():
    p = payload()

    name = str(p.get('name', '')).strip()
    kind = str(p.get('type', 'Lainnya')).strip()
    details = str(p.get('details', '')).strip()
    account = str(p.get('account_name', '')).strip()

    if not name:
        return api_error('Nama metode pembayaran wajib diisi.')

    qr_image = None
    uploaded_file = request.files.get('qr_image')

    if kind.lower() == 'qris':
        if not uploaded_file or not uploaded_file.filename:
            return api_error('Foto QRIS wajib diunggah.')

        extension = Path(uploaded_file.filename).suffix.lower()

        if extension not in ALLOWED_QRIS_EXTENSIONS:
            return api_error('Format gambar harus PNG, JPG, JPEG, atau WEBP.')

        image_data = uploaded_file.read()

        if not image_data:
            return api_error('File gambar kosong.')

        if len(image_data) > MAX_QRIS_SIZE:
            return api_error('Ukuran gambar maksimal 5 MB.')

        uploaded_file.seek(0)

        filename = f'{secrets.token_hex(16)}{extension}'
        uploaded_file.save(UPLOAD_QRIS / filename)

        qr_image = f'uploads/qris/{filename}'

    db.add_payment_method(
        current_space()['id'],
        name,
        kind,
        details,
        account,
        qr_image
    )

    return jsonify({'ok': True})


@app.delete('/api/payment-methods/<mid>')
@admin_required
def delete_payment_method(mid):
    deleted = db.delete_payment_method(
        current_space()['id'],
        mid
    )

    if not deleted:
        return api_error('Metode pembayaran tidak ditemukan.')

    return jsonify({'ok': True})


# =========================================================
# 11. MANAJEMEN TAGIHAN
# =========================================================

@app.post('/api/bills')
@admin_required
def create_bill():
    p = payload()

    try:
        amount = float(p.get('amount', 0))
    except (TypeError, ValueError):
        return api_error('Nominal tidak valid.')

    desc = str(p.get('description', '')).strip()
    uid = str(p.get('user_id', '')).strip()

    if amount <= 0 or not desc or not uid:
        return api_error(
            'Lengkapi anggota, keterangan, dan nominal.'
        )

    if not db.is_member(current_space()['id'], uid):
        return api_error('Anggota tidak ditemukan di ruang ini.')

    try:
        db.create_bill(
            current_space()['id'],
            uid,
            desc,
            amount,
            str(p.get('due', '')),
            p.get('payment_method_id')
        )
    except ValueError as e:
        return api_error(str(e))

    return jsonify({'ok': True})


@app.post('/api/bills/bulk')
@admin_required
def create_bulk_bills():
    p = payload()

    ids = p.get('user_ids') or []

    try:
        amount = float(p.get('amount', 0))
    except (TypeError, ValueError):
        return api_error('Nominal tidak valid.')

    desc = str(p.get('description', '')).strip()
    sid = current_space()['id']

    if amount <= 0 or not desc:
        return api_error('Keterangan dan nominal wajib diisi.')

    if p.get('all_members'):
        ids = [
            m['id']
            for m in db.space_data(sid)['members']
        ]

    if not ids:
        return api_error('Pilih minimal satu anggota.')

    created = 0

    for uid in dict.fromkeys(ids):
        if db.is_member(sid, uid):
            try:
                db.create_bill(
                    sid,
                    uid,
                    desc,
                    amount,
                    str(p.get('due', '')),
                    p.get('payment_method_id')
                )

                created += 1

            except ValueError as e:
                return api_error(str(e))

    return jsonify({
        'ok': True,
        'created': created
    })


@app.delete('/api/bills/<bill_id>')
@admin_required
def delete_bill(bill_id):
    try:
        db.delete_bill(
            current_space()['id'],
            bill_id
        )
    except ValueError as e:
        return api_error(str(e))

    return jsonify({'ok': True})


# =========================================================
# 12. PENGATURAN TAGIHAN BULANAN
# =========================================================

@app.post('/api/monthly-settings')
@admin_required
def monthly_settings():
    p = payload()

    try:
        amount = float(p.get('amount', 0))
        day = int(p.get('day', 1))
    except (TypeError, ValueError):
        return api_error('Nominal atau tanggal tidak valid.')

    desc = str(
        p.get('description', 'Iuran Kas Bulanan')
    ).strip()

    if amount <= 0 or not desc or not 1 <= day <= 28:
        return api_error(
            'Nominal harus lebih dari nol dan tanggal antara 1–28.'
        )

    db.configure_monthly(
        current_space()['id'],
        amount,
        desc,
        day
    )

    db.generate_monthly_bills()

    return jsonify({'ok': True})


# =========================================================
# 13. PEMBAYARAN DAN VERIFIKASI
# =========================================================

@app.post('/api/bills/<bill_id>/pay')
@space_required
def pay_bill(bill_id):
    p = payload()

    sid = current_space()['id']
    uid = current_user()['id']

    payment_method_id = p.get('payment_method_id')
    payment_note = str(p.get('payment_note', '')).strip()

    if not payment_method_id:
        return api_error('Pilih metode pembayaran terlebih dahulu.')

    methods = db.space_data(sid)['payment_methods']

    method = next(
        (m for m in methods if m['id'] == payment_method_id),
        None
    )

    if not method:
        return api_error('Metode pembayaran tidak valid.')

    is_cash = str(method.get('type', '')).strip().lower() == 'tunai'

    proof_file = request.files.get('proof_image')
    proof_image = ''
    saved_path = None

    if not is_cash:
        if not proof_file or not proof_file.filename:
            return api_error('Upload bukti pembayaran terlebih dahulu.')

        extension = Path(proof_file.filename).suffix.lower()

        if extension not in ALLOWED_PROOF_EXTENSIONS:
            return api_error('Format gambar harus PNG, JPG, JPEG, atau WEBP.')

        proof_file.seek(0, 2)
        file_size = proof_file.tell()
        proof_file.seek(0)

        if file_size == 0:
            return api_error('File gambar kosong.')

        if file_size > MAX_PROOF_SIZE:
            return api_error('Ukuran bukti maksimal 5 MB.')

        filename = f'{uuid.uuid4().hex}{extension}'
        saved_path = UPLOAD_PROOFS / filename

        proof_file.save(saved_path)
        proof_image = f'uploads/proofs/{filename}'

    try:
        db.pay_bill(
            sid,
            bill_id,
            uid,
            payment_method_id,
            payment_note,
            proof_image
        )

    except ValueError as e:
        if saved_path and saved_path.exists():
            saved_path.unlink()

        return api_error(str(e))

    except Exception:
        if saved_path and saved_path.exists():
            saved_path.unlink()

        raise

    return jsonify({'ok': True})


@app.post('/api/payments/<trx_id>/<decision>')
@admin_required
def decide(trx_id, decision):
    if decision not in ('approve', 'reject'):
        return api_error('Aksi tidak dikenal.')

    try:
        db.decide(
            current_space()['id'],
            trx_id,
            decision
        )
    except ValueError as e:
        return api_error(str(e))

    return jsonify({'ok': True})


# =========================================================
# 14. PENGELOLAAN PENGELUARAN
# =========================================================

@app.post('/api/expenses')
@admin_required
def expense():
    p = payload()

    try:
        amount = float(p.get('amount', 0))
    except (TypeError, ValueError):
        return api_error('Nominal tidak valid.')

    desc = str(p.get('description', '')).strip()

    if amount <= 0 or not desc:
        return api_error('Keterangan dan nominal wajib diisi.')

    db.add_expense(
        current_space()['id'],
        current_user()['id'],
        desc,
        amount
    )

    return jsonify({'ok': True})


# =========================================================
# 15. HEALTH CHECK
# =========================================================

@app.get('/api/health')
def health():
    return jsonify({
        'ok': True,
        'app': 'KasKita One',
        'timezone': 'Asia/Jakarta'
    })


# =========================================================
# 16. PROSES OTOMATIS TAGIHAN BULANAN
# =========================================================

def monthly_worker():
    while True:
        try:
            now = datetime.now(WIB)

            if now.day == 1:
                db.generate_monthly_bills(
                    now.strftime('%Y-%m')
                )

        except Exception as e:
            print('Pembuatan tagihan bulanan:', e)

        time.sleep(3600)


# =========================================================
# 17. MENJALANKAN APLIKASI
# =========================================================

if __name__ == '__main__':
    db.initialize()
    db.generate_monthly_bills()

    threading.Thread(
        target=monthly_worker,
        daemon=True
    ).start()

    url = 'http://127.0.0.1:5051'

    threading.Timer(
        1.0,
        lambda: webbrowser.open(url)
    ).start()

    print(
        'KasKita One berjalan di',
        url,
        '| Zona waktu WIB | Ctrl+C untuk berhenti'
    )

    app.run(
        host='127.0.0.1',
        port=5051,
        debug=False
    )
