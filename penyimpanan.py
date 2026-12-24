
import sqlite3
import uuid
import hashlib
import secrets

from pathlib import Path
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo


# =========================================================
# 01. KONFIGURASI WAKTU
# =========================================================

WIB = ZoneInfo('Asia/Jakarta')

def hash_otp(code):
    return hashlib.sha256(code.encode()).hexdigest()


def normalize_phone(phone):
    phone = ''.join(
        ch for ch in str(phone)
        if ch.isdigit()
    )

    if phone.startswith('0'):
        phone = '62' + phone[1:]

    return phone




def now_wib():
    return datetime.now(WIB).isoformat(timespec='seconds')


# =========================================================
# 02. KEAMANAN PASSWORD
# =========================================================

def make_password_hash(password):
    salt = secrets.token_hex(16)

    digest = hashlib.pbkdf2_hmac(
        'sha256',
        password.encode(),
        salt.encode(),
        310000
    ).hex()

    return f'pbkdf2_sha256${salt}${digest}'


def verify_password_hash(stored, password):
    try:
        method, salt, digest = stored.split('$', 2)

        check = hashlib.pbkdf2_hmac(
            'sha256',
            password.encode(),
            salt.encode(),
            310000
        ).hex()

        return (
            method == 'pbkdf2_sha256'
            and secrets.compare_digest(check, digest)
        )

    except (ValueError, AttributeError):
        return False


# =========================================================
# 03. DATABASE
# =========================================================

class Database:

    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def connect(self):
        c = sqlite3.connect(self.path, timeout=30)
        c.row_factory = sqlite3.Row

        c.execute('PRAGMA foreign_keys=ON')
        c.execute('PRAGMA busy_timeout=30000')

        return c

    # =====================================================
    # 04. INISIALISASI DATABASE DAN MIGRASI
    # =====================================================

    def initialize(self):
        # Migrasi aman: tidak menghapus atau membuat ulang data lama.
        with self.connect() as c:
            c.executescript('''
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    username TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS spaces (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    description TEXT,
                    invite_code TEXT UNIQUE NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS memberships (
                    space_id TEXT NOT NULL,
                    user_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (space_id, user_id),
                    FOREIGN KEY (space_id)
                        REFERENCES spaces(id) ON DELETE CASCADE,
                    FOREIGN KEY (user_id)
                        REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS bills (
                    id TEXT PRIMARY KEY,
                    space_id TEXT NOT NULL,
                    user_id TEXT NOT NULL,
                    description TEXT NOT NULL,
                    amount REAL NOT NULL,
                    due TEXT,
                    status TEXT NOT NULL DEFAULT 'Belum Lunas',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (space_id) REFERENCES spaces(id),
                    FOREIGN KEY (user_id) REFERENCES users(id)
                );

                CREATE TABLE IF NOT EXISTS transactions (
                    id TEXT PRIMARY KEY,
                    space_id TEXT NOT NULL,
                    user_id TEXT,
                    kind TEXT NOT NULL,
                    description TEXT NOT NULL,
                    amount REAL NOT NULL,
                    status TEXT NOT NULL,
                    bill_id TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (space_id) REFERENCES spaces(id),
                    FOREIGN KEY (user_id) REFERENCES users(id)
                );

                CREATE TABLE IF NOT EXISTS payment_methods (
                id TEXT PRIMARY KEY,
                space_id TEXT NOT NULL,
                name TEXT NOT NULL,
                type TEXT NOT NULL,
                details TEXT DEFAULT '',
                account_name TEXT DEFAULT '',
                qr_image TEXT DEFAULT '',
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                FOREIGN KEY (space_id)
                    REFERENCES spaces(id) ON DELETE CASCADE
            );

                CREATE TABLE IF NOT EXISTS monthly_settings (
                    space_id TEXT PRIMARY KEY,
                    amount REAL NOT NULL,
                    description TEXT NOT NULL,
                    day INTEGER NOT NULL DEFAULT 1,
                    is_active INTEGER NOT NULL DEFAULT 1,
                    last_generated TEXT,
                    FOREIGN KEY (space_id)
                        REFERENCES spaces(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS monthly_runs (
                    id TEXT PRIMARY KEY,
                    space_id TEXT NOT NULL,
                    period TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    UNIQUE (space_id, period),
                    FOREIGN KEY (space_id)
                        REFERENCES spaces(id) ON DELETE CASCADE
                );
            ''')
                        # Migrasi nomor WhatsApp pengguna.
            user_cols = {
                r['name']
                for r in c.execute('PRAGMA table_info(users)')
            }

            for name, definition in [
                ('whatsapp_phone', 'TEXT'),
                ('whatsapp_verified', 'INTEGER NOT NULL DEFAULT 0'),
                ('whatsapp_verified_at', 'TEXT')
            ]:
                if name not in user_cols:
                    c.execute(
                        f'ALTER TABLE users ADD COLUMN {name} {definition}'
                    )

            c.execute('''
                CREATE UNIQUE INDEX IF NOT EXISTS
                idx_users_whatsapp_phone
                ON users(whatsapp_phone)
                WHERE whatsapp_phone IS NOT NULL
                AND whatsapp_phone != ''
            ''')

            # Tabel OTP WhatsApp.
            c.execute('''
                CREATE TABLE IF NOT EXISTS whatsapp_otps (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    purpose TEXT NOT NULL,
                    target_phone TEXT,
                    otp_hash TEXT NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    consumed_at TEXT,
                    FOREIGN KEY (user_id)
                        REFERENCES users(id) ON DELETE CASCADE
                )
            ''')

            # Migrasi kolom tabel bills.
            bill_cols = {
                r['name']
                for r in c.execute('PRAGMA table_info(bills)')
            }

            for name, definition in [
                ('payment_method_id', 'TEXT'),
                ('monthly_period', 'TEXT')
            ]:
                if name not in bill_cols:
                    c.execute(
                        f'ALTER TABLE bills ADD COLUMN {name} {definition}'
                    )
            # Migrasi kolom tabel transactions.
            trx_cols = {
                 r['name']
                for r in c.execute('PRAGMA table_info(transactions)')
            }

            for name, definition in [
                ('payment_method_id', 'TEXT'),
                ('payment_note', 'TEXT'),
                ('proof_image', 'TEXT')
            ]:
                if name not in trx_cols:
                 c.execute(
                     f'ALTER TABLE transactions ADD COLUMN {name} {definition}'
                 )

            # Migrasi kolom tabel payment_methods.
            payment_cols = {
                r['name']
                for r in c.execute('PRAGMA table_info(payment_methods)')
            }

            if 'qr_image' not in payment_cols:
                c.execute(
                    "ALTER TABLE payment_methods ADD COLUMN qr_image TEXT DEFAULT ''"
                )

            # Data demo hanya dibuat jika database benar-benar kosong.
            if c.execute(
                'SELECT COUNT(*) FROM users'
            ).fetchone()[0] == 0:

                c.execute(
                    '''
                    INSERT INTO users
                    (id, name, username, password_hash)
                    VALUES (?, ?, ?, ?)
                    ''',
                    (
                        'demo-admin',
                        'Bendahara Demo',
                        'bendahara',
                        make_password_hash('admin123')
                    )
                )

                c.execute(
                    '''
                    INSERT INTO users
                    (id, name, username, password_hash)
                    VALUES (?, ?, ?, ?)
                    ''',
                    (
                        'demo-member',
                        'Anggota Demo',
                        'anggota',
                        make_password_hash('mhs123')
                    )
                )

                c.execute(
                    '''
                    INSERT INTO spaces
                    (id, name, kind, description, invite_code)
                    VALUES (?, ?, ?, ?, ?)
                    ''',
                    (
                        'demo-space',
                        'Kelas TI A',
                        'Kelas',
                        'Ruang kas contoh untuk mencoba KasKita One.',
                        'KASKITA1'
                    )
                )

                c.execute(
                    '''
                    INSERT INTO memberships
                    (space_id, user_id, role)
                    VALUES (?, ?, ?)
                    ''',
                    ('demo-space', 'demo-admin', 'Bendahara')
                )

                c.execute(
                    '''
                    INSERT INTO memberships
                    (space_id, user_id, role)
                    VALUES (?, ?, ?)
                    ''',
                    ('demo-space', 'demo-member', 'Anggota')
                )

    # =====================================================
    # 05. PENGELOLAAN PENGGUNA
    # =====================================================

    def user_by_id(self, uid):
        with self.connect() as c:
            r = c.execute(
                'SELECT * FROM users WHERE id = ?',
                (uid,)
            ).fetchone()

            return dict(r) if r else None

    
    def user_by_username(self, u):
        with self.connect() as c:
            r = c.execute(
                'SELECT * FROM users WHERE username = ?',
                (u,)
            ).fetchone()

            return dict(r) if r else None

    def user_by_verified_whatsapp(self, phone):
        with self.connect() as c:
            r = c.execute(
                '''
                SELECT *
                FROM users
                WHERE whatsapp_phone = ?
                AND whatsapp_verified = 1
                ''',
                (phone,)
            ).fetchone()

            return dict(r) if r else None

    def create_user(self, name, username, password_hash):
        uid = uuid.uuid4().hex

        try:
            with self.connect() as c:
                c.execute(
                    '''
                    INSERT INTO users
                    (id, name, username, password_hash)
                    VALUES (?, ?, ?, ?)
                    ''',
                    (uid, name, username, password_hash)
                )

        except sqlite3.IntegrityError:
            raise ValueError('Username sudah digunakan.')

        return uid

    def update_username(self, user_id, new_username):
        try:
            with self.connect() as c:
                c.execute(
                    '''
                    UPDATE users
                    SET username = ?
                    WHERE id = ?
                    ''',
                    (new_username, user_id)
                )

        except sqlite3.IntegrityError:
            raise ValueError('Username sudah digunakan.')

    # =====================================================
    # PENGELOLAAN WHATSAPP DAN OTP
    # =====================================================

    def set_user_whatsapp(self, uid, phone):
        try:
            with self.connect() as c:
                c.execute(
                    '''
                    UPDATE users
                    SET whatsapp_phone = ?,
                        whatsapp_verified = 0,
                        whatsapp_verified_at = NULL
                    WHERE id = ?
                    ''',
                    (phone, uid)
                )

        except sqlite3.IntegrityError:
            raise ValueError(
                'Nomor WhatsApp sudah digunakan akun lain.'
            )

    def verify_user_whatsapp(self, uid, phone):
        with self.connect() as c:
            c.execute(
                '''
                UPDATE users
                SET whatsapp_phone = ?,
                    whatsapp_verified = 1,
                    whatsapp_verified_at = ?
                WHERE id = ?
                ''',
                (phone, now_wib(), uid)
            )

    def create_whatsapp_otp(
        self,
        uid,
        purpose,
        otp_hash,
        target_phone=None
    ):
        now = datetime.now(WIB)

        with self.connect() as c:
            recent = c.execute(
                '''
                SELECT COUNT(*) AS total
                FROM whatsapp_otps
                WHERE user_id = ?
                AND purpose = ?
                AND created_at >= ?
                ''',
                (
                    uid,
                    purpose,
                    (now - timedelta(hours=1)).isoformat()
                )
            ).fetchone()['total']

            if recent >= 5:
                raise ValueError(
                    'Batas permintaan OTP tercapai. Coba lagi nanti.'
                )

            latest = c.execute(
                '''
                SELECT created_at
                FROM whatsapp_otps
                WHERE user_id = ?
                AND purpose = ?
                ORDER BY created_at DESC
                LIMIT 1
                ''',
                (uid, purpose)
            ).fetchone()

            if latest:
                last_time = datetime.fromisoformat(
                    latest['created_at']
                )

                if (now - last_time).total_seconds() < 60:
                    raise ValueError(
                        'Tunggu 60 detik sebelum meminta OTP baru.'
                    )

            c.execute(
                '''
                UPDATE whatsapp_otps
                SET consumed_at = ?
                WHERE user_id = ?
                AND purpose = ?
                AND consumed_at IS NULL
                ''',
                (now.isoformat(), uid, purpose)
            )

            c.execute(
                '''
                INSERT INTO whatsapp_otps (
                    id,
                    user_id,
                    purpose,
                    target_phone,
                    otp_hash,
                    created_at,
                    expires_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ''',
                (
                    uuid.uuid4().hex,
                    uid,
                    purpose,
                    target_phone,
                    otp_hash,
                    now.isoformat(),
                    (now + timedelta(minutes=5)).isoformat()
                )
            )

    def consume_whatsapp_otp(
        self,
        uid,
        purpose,
        otp_hash
    ):
        now = datetime.now(WIB)

        with self.connect() as c:
            row = c.execute(
                '''
                SELECT *
                FROM whatsapp_otps
                WHERE user_id = ?
                AND purpose = ?
                AND consumed_at IS NULL
                ORDER BY created_at DESC
                LIMIT 1
                ''',
                (uid, purpose)
            ).fetchone()

            if not row:
                return None

            expires = datetime.fromisoformat(
                row['expires_at']
            )

            if now >= expires or row['attempts'] >= 5:
                c.execute(
                    '''
                    UPDATE whatsapp_otps
                    SET consumed_at = ?
                    WHERE id = ?
                    ''',
                    (now.isoformat(), row['id'])
                )
                return None

            c.execute(
                '''
                UPDATE whatsapp_otps
                SET attempts = attempts + 1
                WHERE id = ?
                ''',
                (row['id'],)
            )

            if not secrets.compare_digest(
                row['otp_hash'],
                otp_hash
            ):
                return None

            c.execute(
                '''
                UPDATE whatsapp_otps
                SET consumed_at = ?
                WHERE id = ?
                ''',
                (now.isoformat(), row['id'])
            )

            return row['target_phone']

    def update_user_password(self, uid, password_hash):
        with self.connect() as c:
            result = c.execute(
                '''
                UPDATE users
                SET password_hash = ?
                WHERE id = ?
                ''',
                (password_hash, uid)
            )

            if result.rowcount:
                c.execute(
                    '''
                    UPDATE whatsapp_otps
                    SET consumed_at = ?
                    WHERE user_id = ?
                    AND consumed_at IS NULL
                    ''',
                    (now_wib(), uid)
                )

            return result.rowcount > 0

    # =====================================================
    # 06. PENGELOLAAN RUANG KAS
    # =====================================================

    def create_space(self, uid, name, kind, description, code):
        sid = uuid.uuid4().hex

        with self.connect() as c:
            c.execute(
                '''
                INSERT INTO spaces
                (id, name, kind, description, invite_code)
                VALUES (?, ?, ?, ?, ?)
                ''',
                (sid, name, kind, description, code)
            )

            c.execute(
                '''
                INSERT INTO memberships
                (space_id, user_id, role)
                VALUES (?, ?, ?)
                ''',
                (sid, uid, 'Bendahara')
            )

        return sid

    def user_spaces(self, uid):
        with self.connect() as c:
            return [
                dict(x)
                for x in c.execute(
                    '''
                    SELECT
                        s.id,
                        s.name,
                        s.kind,
                        s.description,
                        s.invite_code,
                        m.role
                    FROM spaces s
                    JOIN memberships m ON m.space_id = s.id
                    WHERE m.user_id = ?
                    ORDER BY s.name
                    ''',
                    (uid,)
                )
            ]

    def space_for_user(self, uid, sid):
        with self.connect() as c:
            r = c.execute(
                '''
                SELECT
                    s.id,
                    s.name,
                    s.kind,
                    s.description,
                    s.invite_code,
                    m.role
                FROM spaces s
                JOIN memberships m ON m.space_id = s.id
                WHERE m.user_id = ? AND s.id = ?
                ''',
                (uid, sid)
            ).fetchone()

            return dict(r) if r else None

    def code_exists(self, code):
        with self.connect() as c:
            return c.execute(
                'SELECT 1 FROM spaces WHERE invite_code = ?',
                (code,)
            ).fetchone() is not None

    def space_by_code(self, code):
        with self.connect() as c:
            r = c.execute(
                'SELECT * FROM spaces WHERE invite_code = ?',
                (code,)
            ).fetchone()

            return dict(r) if r else None

    # =====================================================
    # 07. PENGELOLAAN ANGGOTA
    # =====================================================

    def add_member(self, sid, uid, role='Anggota'):
        with self.connect() as c:
            try:
                c.execute(
                    '''
                    INSERT INTO memberships
                    (space_id, user_id, role)
                    VALUES (?, ?, ?)
                    ''',
                    (sid, uid, role)
                )

            except sqlite3.IntegrityError:
                raise ValueError(
                    'Pengguna sudah menjadi anggota ruang kas ini.'
                )

    def remove_member(self, sid, uid):
        with self.connect() as c:
            c.execute(
                '''
                DELETE FROM memberships
                WHERE space_id = ?
                AND user_id = ?
                AND role = 'Anggota'
                ''',
                (sid, uid)
            )

    def is_member(self, sid, uid):
        with self.connect() as c:
            return c.execute(
                '''
                SELECT 1 FROM memberships
                WHERE space_id = ? AND user_id = ?
                ''',
                (sid, uid)
            ).fetchone() is not None

    
    def delete_empty_space(self, sid, uid):
        with self.connect() as c:
            try:
                c.execute('BEGIN IMMEDIATE')

                owner = c.execute(
                    '''
                    SELECT role
                    FROM memberships
                    WHERE space_id = ? AND user_id = ?
                    ''',
                    (sid, uid)
                ).fetchone()

                if not owner or owner['role'] != 'Bendahara':
                    raise ValueError(
                        'Hanya Bendahara yang bisa menghapus ruang kas.'
                    )

                other_members = c.execute(
                    '''
                    SELECT COUNT(*)
                    FROM memberships
                    WHERE space_id = ?
                    AND user_id != ?
                    ''',
                    (sid, uid)
                ).fetchone()[0]

                if other_members > 0:
                    raise ValueError(
                        'Ruang kas masih memiliki anggota lain.'
                    )

                c.execute(
                    'DELETE FROM transactions WHERE space_id = ?',
                    (sid,)
                )

                c.execute(
                    'DELETE FROM bills WHERE space_id = ?',
                    (sid,)
                )

                c.execute(
                    'DELETE FROM spaces WHERE id = ?',
                    (sid,)
                )

            except Exception:
                c.rollback()
                raise


    # =====================================================
    # 08. MENGAMBIL DATA RUANG KAS
    # =====================================================

    def space_data(self, sid):
        with self.connect() as c:

            members = [
                dict(x)
                for x in c.execute(
                    '''
                    SELECT
                        u.id,
                        u.name,
                        u.username,
                        m.role,
                        m.joined_at
                    FROM users u
                    JOIN memberships m ON m.user_id = u.id
                    WHERE m.space_id = ?
                    ORDER BY
                        CASE m.role
                            WHEN 'Bendahara' THEN 0
                            ELSE 1
                        END,
                        u.name
                    ''',
                    (sid,)
                )
            ]

            
            bills = [
                dict(x)
                for x in c.execute(
                    '''
                    SELECT
                        b.*,
                        u.name AS member_name,

                        COALESCE(
                            trx_pm.name,
                            bill_pm.name
                        ) AS payment_method_name,

                        COALESCE(
                            trx_pm.type,
                            bill_pm.type
                        ) AS payment_method_type,

                        COALESCE(
                            trx_pm.details,
                            bill_pm.details
                        ) AS payment_method_details,

                        COALESCE(
                            trx_pm.account_name,
                            bill_pm.account_name
                        ) AS payment_account_name,

                        COALESCE(
                            trx_pm.qr_image,
                            bill_pm.qr_image
                        ) AS payment_method_qr_image

                    FROM bills b

                    JOIN users u ON u.id = b.user_id

                    LEFT JOIN payment_methods bill_pm
                        ON bill_pm.id = b.payment_method_id

                    LEFT JOIN transactions t
                        ON t.id = (
                            SELECT t2.id
                            FROM transactions t2
                            WHERE t2.bill_id = b.id
                            ORDER BY t2.created_at DESC
                            LIMIT 1
                        )

                    LEFT JOIN payment_methods trx_pm
                        ON trx_pm.id = t.payment_method_id

                    WHERE b.space_id = ?
                    ORDER BY b.created_at DESC
                    ''',
                    (sid,)
                )
            ]


            trx = [
                dict(x)
                for x in c.execute(
                    '''
                    SELECT
                        t.*,
                        u.name AS member_name,
                        pm.name AS payment_method_name
                    FROM transactions t
                    LEFT JOIN users u ON u.id = t.user_id
                    LEFT JOIN payment_methods pm
                        ON pm.id = t.payment_method_id
                    WHERE t.space_id = ?
                    ORDER BY t.created_at DESC
                    ''',
                    (sid,)
                )
            ]

            methods = [
                dict(x)
                for x in c.execute(
                    '''
                    SELECT *
                    FROM payment_methods
                    WHERE space_id = ?
                    AND is_active = 1
                    ORDER BY created_at
                    ''',
                    (sid,)
                )
            ]

            expenses = [
                x for x in trx
                if x['kind'] == 'Pengeluaran'
                and x['status'] == 'Terverifikasi'
            ]

            return {
                'members': members,
                'bills': bills,
                'transactions': trx,
                'payment_methods': methods,
                'expenses': expenses
            }

    
    # =====================================================
    # 09. METODE PEMBAYARAN
    # =====================================================

    def add_payment_method(
        self,
        sid,
        name,
        kind,
        details='',
        account_name='',
        qr_image=''
    ):
        mid = uuid.uuid4().hex

        with self.connect() as c:
            c.execute(
                '''
                INSERT INTO payment_methods
                (
                    id,
                    space_id,
                    name,
                    type,
                    details,
                    account_name,
                    qr_image,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ''',
                (
                    mid,
                    sid,
                    name,
                    kind,
                    details,
                    account_name,
                    qr_image,
                    now_wib()
                )
            )

        return mid


    def delete_payment_method(self, sid, mid):
        with self.connect() as c:
            result = c.execute(
                '''
                DELETE FROM payment_methods
                WHERE id = ? AND space_id = ?
                ''',
                (mid, sid)
            )

            return result.rowcount > 0




    # =====================================================
    # 10. PENGELOLAAN TAGIHAN
    # =====================================================

    def create_bill(
        self,
        sid,
        uid,
        desc,
        amount,
        due,
        payment_method_id=None,
        monthly_period=None
    ):
        bid = uuid.uuid4().hex[:12].upper()

        with self.connect() as c:
            if payment_method_id and not c.execute(
                '''
                SELECT 1 FROM payment_methods
                WHERE id = ?
                AND space_id = ?
                AND is_active = 1
                ''',
                (payment_method_id, sid)
            ).fetchone():
                raise ValueError('Metode pembayaran tidak valid.')

            c.execute(
                '''
                INSERT INTO bills
                (
                    id,
                    space_id,
                    user_id,
                    description,
                    amount,
                    due,
                    payment_method_id,
                    monthly_period,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''',
                (
                    bid,
                    sid,
                    uid,
                    desc,
                    amount,
                    due,
                    payment_method_id,
                    monthly_period,
                    now_wib()
                )
            )

        return bid

    
    def delete_bill(self, sid, bid):
        with self.connect() as c:
            bill = c.execute(
                '''
                SELECT id, status
                FROM bills
                WHERE id = ?
                AND space_id = ?
                ''',
                (bid, sid)
            ).fetchone()

            if not bill:
                raise ValueError('Tagihan tidak ditemukan.')

            if bill['status'] == 'Lunas':
                raise ValueError(
                    'Tagihan yang sudah lunas tidak bisa dihapus.'
                )

            transaction = c.execute(
                '''
                SELECT id
                FROM transactions
                WHERE bill_id = ?
                LIMIT 1
                ''',
                (bid,)
            ).fetchone()

            if transaction:
                raise ValueError(
                    'Tagihan sudah memiliki riwayat pembayaran '
                    'dan tidak bisa dihapus.'
                )

            c.execute(
                '''
                DELETE FROM bills
                WHERE id = ?
                AND space_id = ?
                ''',
                (bid, sid)
            )


    # =====================================================
    # 11. PEMBAYARAN TAGIHAN
    # =====================================================

    def pay_bill(
        self,
        sid,
        bid,
        uid,
        payment_method_id=None,
        payment_note='',
        proof_image=''
    ):
        with self.connect() as c:
            b = c.execute(
                '''
                SELECT * FROM bills
                WHERE id = ?
                AND space_id = ?
                AND user_id = ?
                ''',
                (bid, sid, uid)
            ).fetchone()

            if not b or b['status'] == 'Lunas':
                raise ValueError(
                    'Tagihan tidak ditemukan atau sudah lunas.'
                )

            if c.execute(
                '''
                SELECT 1 FROM transactions
                WHERE bill_id = ?
                AND status = 'Menunggu Verifikasi'
                ''',
                (bid,)
            ).fetchone():
                raise ValueError(
                    'Pembayaran masih menunggu verifikasi.'
                )

            if payment_method_id and not c.execute(
                '''
                SELECT 1 FROM payment_methods
                WHERE id = ?
                AND space_id = ?
                AND is_active = 1
                ''',
                (payment_method_id, sid)
            ).fetchone():
                raise ValueError('Metode pembayaran tidak valid.')

            tid = uuid.uuid4().hex[:12].upper()

            c.execute(
                '''
                INSERT INTO transactions
                (
                    id,
                    space_id,
                    user_id,
                    kind,
                    description,
                    amount,
                    status,
                    bill_id,
                    payment_method_id,
                    payment_note,
                    proof_image,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''',
                (
                    tid,
                    sid,
                    uid,
                    'Pemasukan',
                    b['description'],
                    b['amount'],
                    'Menunggu Verifikasi',
                    bid,
                    payment_method_id,
                    payment_note,
                    proof_image,
                    now_wib()
                )
            )

            c.execute(
                '''
                UPDATE bills
                SET status = 'Menunggu Verifikasi'
                WHERE id = ?
                ''',
                (bid,)
            )

    # =====================================================
    # 12. VERIFIKASI PEMBAYARAN
    # =====================================================

    def decide(self, sid, tid, decision):
        with self.connect() as c:
            t = c.execute(
                '''
                SELECT * FROM transactions
                WHERE id = ? AND space_id = ?
                ''',
                (tid, sid)
            ).fetchone()

            if not t or t['status'] != 'Menunggu Verifikasi':
                raise ValueError(
                    'Pengajuan tidak ditemukan atau sudah diproses.'
                )

            c.execute(
                '''
                UPDATE transactions
                SET status = ?
                WHERE id = ?
                ''',
                (
                    'Terverifikasi'
                    if decision == 'approve'
                    else 'Ditolak',
                    tid
                )
            )

            if t['bill_id']:
                c.execute(
                    '''
                    UPDATE bills
                    SET status = ?
                    WHERE id = ?
                    ''',
                    (
                        'Lunas'
                        if decision == 'approve'
                        else 'Belum Lunas',
                        t['bill_id']
                    )
                )

    # =====================================================
    # 13. PENGELOLAAN PENGELUARAN
    # =====================================================

    def add_expense(self, sid, uid, desc, amount):
        with self.connect() as c:
            c.execute(
                '''
                INSERT INTO transactions
                (
                    id,
                    space_id,
                    user_id,
                    kind,
                    description,
                    amount,
                    status,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ''',
                (
                    uuid.uuid4().hex[:12].upper(),
                    sid,
                    uid,
                    'Pengeluaran',
                    desc,
                    amount,
                    'Terverifikasi',
                    now_wib()
                )
            )

    # =====================================================
    # 14. PENGATURAN KAS BULANAN
    # =====================================================

    def configure_monthly(
        self,
        sid,
        amount,
        description,
        day=1
    ):
        with self.connect() as c:
            c.execute(
                '''
                INSERT INTO monthly_settings
                (
                    space_id,
                    amount,
                    description,
                    day,
                    is_active
                )
                VALUES (?, ?, ?, ?, 1)
                ON CONFLICT(space_id)
                DO UPDATE SET
                    amount = excluded.amount,
                    description = excluded.description,
                    day = excluded.day,
                    is_active = 1
                ''',
                (sid, amount, description, day)
            )

    # =====================================================
    # 15. GENERATE TAGIHAN BULANAN OTOMATIS
    # =====================================================

    def generate_monthly_bills(self, period=None):
        now = datetime.now(WIB)

        period = period or now.strftime('%Y-%m')
        due = f'{period}-01'
        created = 0

        with self.connect() as c:
            settings = c.execute(
                '''
                SELECT * FROM monthly_settings
                WHERE is_active = 1
                '''
            ).fetchall()

            for setting in settings:
                sid = setting['space_id']

                try:
                    c.execute(
                        '''
                        INSERT INTO monthly_runs
                        (id, space_id, period, created_at)
                        VALUES (?, ?, ?, ?)
                        ''',
                        (
                            uuid.uuid4().hex,
                            sid,
                            period,
                            now_wib()
                        )
                    )

                except sqlite3.IntegrityError:
                    continue

                users = c.execute(
                    '''
                    SELECT user_id FROM memberships
                    WHERE space_id = ?
                    ''',
                    (sid,)
                ).fetchall()

                for member in users:
                    exists = c.execute(
                        '''
                        SELECT 1 FROM bills
                        WHERE space_id = ?
                        AND user_id = ?
                        AND monthly_period = ?
                        ''',
                        (sid, member['user_id'], period)
                    ).fetchone()

                    if not exists:
                        bid = uuid.uuid4().hex[:12].upper()

                        c.execute(
                            '''
                            INSERT INTO bills
                            (
                                id,
                                space_id,
                                user_id,
                                description,
                                amount,
                                due,
                                monthly_period,
                                created_at
                            )
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                            ''',
                            (
                                bid,
                                sid,
                                member['user_id'],
                                setting['description'],
                                setting['amount'],
                                due,
                                period,
                                now_wib()
                            )
                        )

                        created += 1

        return created
