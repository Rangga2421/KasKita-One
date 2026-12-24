/* =========================================================
   KASKITA ONE
   01. KONFIGURASI DAN STATUS APLIKASI
   ========================================================= */

const $ = s => document.querySelector(s);

const state = {
    user: null,
    spaces: [],
    space: null,
    data: null,
    page: 'Dashboard'
};

function applyTheme(theme) {
    const selected = theme === 'dark' ? 'dark' : 'light';

    document.documentElement.dataset.theme = selected;
    localStorage.setItem('kaskita-theme', selected);
}

function loadTheme() {
    const saved = localStorage.getItem('kaskita-theme') || 'light';
    applyTheme(saved);
}

loadTheme();

const rupiah = n => new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
}).format(Number(n || 0));

const dateWIB = () => new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeZone: 'Asia/Jakarta'
}).format(new Date());

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[c]));

let toastTimer;


/* =========================================================
   02. FUNGSI DASAR DAN KOMUNIKASI API
   ========================================================= */

function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        el.classList.remove('show');
    }, 2600);
}

async function api(url, method = 'GET', body) {
    const isFormData = body instanceof FormData;

    const r = await fetch(url, {
        method,
        headers: body && !isFormData
            ? {
                'Content-Type': 'application/json'
            }
            : {},
        body: body
            ? isFormData
                ? body
                : JSON.stringify(body)
            : undefined
    });

    const d = await r.json();

    if (!r.ok) {
        throw Error(d.error || 'Terjadi kesalahan.');
    }

    return d;
}

function moneyField(label, name, value = '', type = 'text') {
    return `
        <div class="field">
            <label>${label}</label>
            <input
                name="${name}"
                type="${type}"
                value="${esc(value)}"
                required
            >
        </div>
    `;
}

function openModal(html) {
    $('#modalContent').innerHTML = html;
    $('#modalBackdrop').classList.remove('hidden');
}

function closeModal() {
    $('#modalBackdrop').classList.add('hidden');
    $('#modalContent').innerHTML = '';
}

function formData(form) {
    return Object.fromEntries(new FormData(form).entries());
}


/* =========================================================
   03. AUTENTIKASI
   ========================================================= */



function auth() {
    $('#appView').classList.add('hidden');
    $('#authView').classList.remove('hidden');

    let mode = 'login';
    let resetUsername = '';

    function renderAuth() {
        let content = `
            <div class="eyebrow">SELAMAT DATANG DI KASKITA ONE</div>
            <h2>Kelola kas<br>lebih mudah.</h2>
            <p class="sub">
                Masuk untuk melanjutkan ke ruang keuangan komunitasmu.
            </p>

            <div class="auth-switch">
                <button class="${mode === 'login' ? 'active' : ''}"
                    data-auth="login">Masuk</button>
                <button class="${mode === 'register' || mode === 'registerOtp' ? 'active' : ''}"
                    data-auth="register">Daftar</button>
            </div>
        `;

        if (mode === 'forgot') {
            content += `
                <h3>Lupa password?</h3>
                <p class="sub">
                    Masukkan username akun untuk menerima kode OTP simulasi.
                </p>

                <form id="forgotForm">
                    <div class="field">
                        <label>Username</label>
                        <input name="username" required>
                    </div>
                    <button class="btn btn-primary btn-block">
                        Minta kode OTP
                    </button>
                </form>

                <button class="btn btn-block" id="backLogin">
                    Kembali ke login
                </button>
            `;
        } else if (mode === 'otp') {
            content += `
                <h3>Verifikasi OTP</h3>
                <p class="sub">
                    Kode simulasi ditujukan ke WhatsApp
                    ${window.resetPhone || ''}.
                </p>

                <div class="demo">
                    OTP prototype: <b>1234</b><br>
                    Kode ini tidak dikirim sungguhan ke WhatsApp.
                </div>

                <form id="resetForm">
                    <div class="field">
                        <label>Kode OTP</label>
                        <input name="otp" inputmode="numeric"
                            maxlength="4" required>
                    </div>

                    <div class="field">
                        <label>Password baru</label>
                        <input name="new_password" type="password"
                            minlength="6" required>
                    </div>

                    <button class="btn btn-primary btn-block">
                        Ubah password
                    </button>
                </form>

                <button class="btn btn-block" id="backLogin">
                    Kembali ke login
                </button>
            `;
        } else if (mode === 'registerOtp') {
            content += `
                <h3>Verifikasi WhatsApp</h3>
                <p class="sub">
                    Verifikasi nomor ${window.registerPhone || ''}.
                </p>

                <div class="demo">
                    OTP prototype: <b>1234</b><br>
                    Kode ini tidak dikirim sungguhan ke WhatsApp.
                </div>

                <form id="registerOtpForm">
                    <div class="field">
                        <label>Kode OTP</label>
                        <input name="otp" inputmode="numeric"
                            maxlength="4" placeholder="Masukkan 1234"
                            required>
                    </div>

                    <button class="btn btn-primary btn-block">
                        Verifikasi dan lanjutkan
                    </button>
                </form>
            `;
        } else {
            content += `
                <form id="authForm">
                    <div class="field">
                        <label>Username</label>
                        <input name="username"
                            autocomplete="username" required>
                    </div>

                    <div id="nameField"
                        class="${mode === 'login' ? 'hidden' : 'field'}">
                        <label>Nama lengkap</label>
                        <input name="name"
                            ${mode === 'register' ? 'required' : ''}>
                    </div>

                    ${mode === 'register' ? `
                        <div class="field">
                            <label>Nomor WhatsApp</label>
                            <input name="phone" type="tel"
                                placeholder="Contoh: 081234567890"
                                required>
                        </div>
                    ` : ''}

                    <div class="field">
                        <label>Password</label>
                        <input name="password" type="password"
                            autocomplete="current-password"
                            required minlength="6">
                    </div>

                    <button class="btn btn-primary btn-block">
                        ${mode === 'login' ? 'Masuk ke KasKita' : 'Buat akun'}
                    </button>
                </form>

                ${mode === 'login' ? `
                    <button class="btn btn-block" id="forgotButton">
                        Lupa Password?
                    </button>
                ` : ''}
            `;
        }

        $('#authContent').innerHTML = content;

        document.querySelectorAll('[data-auth]').forEach(b => {
            b.onclick = () => {
                mode = b.dataset.auth;
                renderAuth();
            };
        });

        const back = $('#backLogin');
        if (back) {
            back.onclick = () => {
                mode = 'login';
                renderAuth();
            };
        }

        const forgotButton = $('#forgotButton');
        if (forgotButton) {
            forgotButton.onclick = () => {
                mode = 'forgot';
                renderAuth();
            };
        }

        const authForm = $('#authForm');

        if (authForm) {
            authForm.onsubmit = async e => {
                e.preventDefault();

                const p = formData(e.target);

                if (mode === 'register') {
                    const phone = p.phone;
                    delete p.phone;

                    let accountCreated = false;

                    try {
                        await api('/api/register', 'POST', p);
                        accountCreated = true;

                        const result = await api(
                            '/api/whatsapp/request',
                            'POST',
                            { phone }
                        );

                        window.registerPhone = result.phone;
                        mode = 'registerOtp';
                        renderAuth();

                        toast('OTP simulasi: 1234');

                    } catch (err) {
                        if (accountCreated) {
                            mode = 'login';
                            renderAuth();

                            toast(
                                'Akun berhasil dibuat, tetapi verifikasi WhatsApp gagal: ' +
                                err.message +
                                '. Silakan login dan atur nomor di Pengaturan.'
                            );
                        } else {
                            toast(err.message);
                        }
                    }

                    return;
                }

                try {
                    await api('/api/login', 'POST', p);
                    await boot();
                } catch (err) {
                    toast(err.message);
                }
            };
        }

        const registerOtpForm = $('#registerOtpForm');

        if (registerOtpForm) {
            registerOtpForm.onsubmit = async e => {
                e.preventDefault();

                const p = formData(e.target);

                try {
                    await api(
                        '/api/whatsapp/verify',
                        'POST',
                        p
                    );

                    toast('Nomor WhatsApp berhasil diverifikasi!');
                    await boot();

                } catch (err) {
                    toast(err.message);
                }
            };
        }

        const forgotForm = $('#forgotForm');

        if (forgotForm) {
            forgotForm.onsubmit = async e => {
                e.preventDefault();

                const p = formData(e.target);
                resetUsername = p.username.trim().toLowerCase();

                try {
                    const result = await api(
                        '/api/forgot-password/request',
                        'POST',
                        { username: resetUsername }
                    );

                    window.resetPhone = result.phone;
                    mode = 'otp';
                    renderAuth();

                } catch (err) {
                    toast(err.message);
                }
            };
        }

        const resetForm = $('#resetForm');

        if (resetForm) {
            resetForm.onsubmit = async e => {
                e.preventDefault();

                const p = formData(e.target);

                try {
                    await api(
                        '/api/forgot-password/reset',
                        'POST',
                        {
                            username: resetUsername,
                            otp: p.otp,
                            new_password: p.new_password
                        }
                    );

                    toast('Password berhasil diubah. Silakan login.');
                    mode = 'login';
                    renderAuth();

                } catch (err) {
                    toast(err.message);
                }
            };
        }
    }

    renderAuth();
}




/* =========================================================
   04. NAVIGASI DAN TAMPILAN UTAMA
   ========================================================= */

function nav() {
    const admin = state.space?.role === 'Bendahara';

    const items = [
        'Dashboard',
        'Tagihan',
        'Pengeluaran',
        'Laporan',
        ...(admin ? ['Anggota', 'Verifikasi'] : []),
        'Pengaturan'
    ];

    const icons = ['⌂', '▤', '↘', '▥', '♙', '✓', '⚙'];

    $('#nav').innerHTML = items.map(x => `
        <button
            class="nav-item ${state.page === x ? 'active' : ''}"
            data-page="${x}"
        >
            <span>${icons[
                ['Dashboard', 'Tagihan', 'Pengeluaran', 'Laporan',
                 'Anggota', 'Verifikasi', 'Pengaturan'].indexOf(x)
            ]}</span>
            ${x}
        </button>
    `).join('');

    document.querySelectorAll('[data-page]').forEach(b => {
        b.onclick = () => {
            state.page = b.dataset.page;

            renderPage();
            nav();

            $('#sidebar').classList.remove('open');
        };
    });
}

function shell() {
    $('#authView').classList.add('hidden');
    $('#appView').classList.remove('hidden');

    $('#userName').textContent = state.user.name;
    $('#avatar').textContent = state.user.name[0].toUpperCase();
    $('#topAvatar').textContent = state.user.name[0].toUpperCase();
    $('#userRole').textContent = state.space?.role || 'Pengguna';
    $('#today').textContent = dateWIB();

    $('#spaceSwitch').innerHTML = `
        <small>RUANG KAS AKTIF</small>
        <b>${esc(state.space?.name || 'Pilih ruang kas')}</b>
        <span>⌄</span>
    `;

    $('#spaceSwitch').onclick = spaceModal;

    nav();

    $('#logout').onclick = async () => {
        await api('/api/logout', 'POST');
        state.user = null;
        auth();
    };

    $('#mobileMenu').onclick = () => {
        $('#sidebar').classList.toggle('open');
    };

    $('#modalClose').onclick = closeModal;

    $('#modalBackdrop').onclick = e => {
        if (e.target === $('#modalBackdrop')) {
            closeModal();
        }
    };
}


/* =========================================================
   05. PENGELOLAAN RUANG KAS
   ========================================================= */

function spaceModal() {
    
    const options = state.spaces.map(s => `
        <div class="switch-card">
            <button
                type="button"
                data-space="${s.id}"
                style="flex:1;text-align:left;background:none;border:0;color:inherit;cursor:pointer"
            >
                <span>
                    <b>${esc(s.name)}</b>
                    <small>${esc(s.kind)} · ${esc(s.role)}</small>
                </span>
            </button>

            ${s.role === 'Bendahara' ? `
                <button
                    type="button"
                    class="btn btn-danger"
                    data-delete-space="${s.id}"
                >
                    Hapus
                </button>
            ` : ''}
        </div>
    `).join('');


    openModal(`
        <h2>Pilih ruang kas</h2>
        <p>Pindah ruang atau buat ruang kas baru.</p>

        <div class="switch-list">
            ${options || '<p>Belum ada ruang kas.</p>'}
        </div>

        <div class="modal-actions">
            <button class="btn btn-light" id="joinSpace">
                Gabung pakai kode
            </button>

            <button class="btn btn-primary" id="newSpace">
                Buat ruang kas
            </button>
        </div>
    `);

    document.querySelectorAll('[data-space]').forEach(b => {
        b.onclick = async () => {
            try {
                await api('/api/spaces/select', 'POST', {
                    space_id: b.dataset.space
                });

                closeModal();
                await boot();
            } catch (e) {
                toast(e.message);
            }
        };
    });


document.querySelectorAll('[data-delete-space]').forEach(b => {
    b.onclick = async () => {
        const confirmed = confirm(
            'Yakin ingin menghapus ruang kas ini secara permanen? Semua tagihan dan riwayat transaksi ruang ini akan ikut terhapus.'
        );

        if (!confirmed) return;

        try {
            await api(
                '/api/spaces/' + b.dataset.deleteSpace,
                'DELETE'
            );

            toast('Ruang kas berhasil dihapus.');

            closeModal();
            await boot();

        } catch (err) {
            toast(err.message);
        }
    };
});

    $('#joinSpace').onclick = () => joinModal();
    $('#newSpace').onclick = () => createSpaceModal();
}

function createSpaceModal() {
    openModal(`
        <h2>Buat ruang kas</h2>

        <form id="spaceForm">
            ${moneyField('Nama ruang kas', 'name', '', 'text')}

            <div class="field">
                <label>Jenis</label>
                <select name="kind">
                    <option>Kelas</option>
                    <option>Angkatan</option>
                    <option>Organisasi</option>
                    <option>UKM</option>
                    <option>Kepanitiaan</option>
                    <option>Komunitas</option>
                    <option>Lainnya</option>
                </select>
            </div>

            <div class="field">
                <label>Deskripsi</label>
                <input name="description">
            </div>

            <h3>Metode pembayaran pertama</h3>

            <div class="field">
                <label>Nama metode (contoh: QRIS / BCA)</label>
                <input name="method_name" placeholder="QRIS" required>
            </div>

            <div class="field">
                <label>Jenis</label>
                <select name="method_type">
                    <option>QRIS</option>
                    <option>Transfer Bank</option>
                    <option>Tunai</option>
                    <option>E-Wallet</option>
                    <option>Lainnya</option>
                </select>
            </div>

            <div class="field">
                <label>Detail pembayaran</label>
                <input name="details">
            </div>

            <div class="field">
                <label>Atas nama</label>
                <input name="account_name">
            </div>

            <div class="field">
                <label>Iuran bulanan (opsional)</label>
                <input name="monthly_amount" type="number" min="0">
            </div>

            <button class="btn btn-primary btn-block">
                Buat ruang kas
            </button>
        </form>
    `);

    $('#spaceForm').onsubmit = async e => {
        e.preventDefault();

        const p = formData(e.target);

        try {
            await api('/api/spaces', 'POST', {
                name: p.name,
                kind: p.kind,
                description: p.description,

                payment_methods: [{
                    name: p.method_name,
                    type: p.method_type,
                    details: p.details,
                    account_name: p.account_name
                }],

                monthly_amount: p.monthly_amount,
                monthly_description: 'Iuran Kas Bulanan'
            });

            closeModal();
            await boot();
        } catch (err) {
            toast(err.message);
        }
    };
}

function joinModal() {
    openModal(`
        <h2>Gabung ruang kas</h2>

        <form id="joinForm">
            ${moneyField('Kode undangan', 'code', '', 'text')}

            <button class="btn btn-primary btn-block">
                Gabung
            </button>
        </form>
    `);

    $('#joinForm').onsubmit = async e => {
        e.preventDefault();

        try {
            await api('/api/spaces/join', 'POST', formData(e.target));

            closeModal();
            await boot();
        } catch (err) {
            toast(err.message);
        }
    };
}


/* =========================================================
   06. HEADER HALAMAN DAN GRAFIK
   ========================================================= */

function pageHead(title, sub, actions = '') {
    return `
        <div class="page-heading">
            <div class="eyebrow">
                KASKITA ONE / ${esc(state.space.name)}
            </div>

            <h1>${title}</h1>
            <p>${sub}</p>

            ${actions ? `<div class="actions">${actions}</div>` : ''}
        </div>
    `;
}



function chart() {
    const months = [];
    const now = new Date();

    for (let i = 5; i >= 0; i--) {
        const d = new Date(
            now.getFullYear(),
            now.getMonth() - i,
            1
        );

        const key = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Jakarta',
            year: 'numeric',
            month: '2-digit'
        }).format(d);

        months.push({
            key,
            label: new Intl.DateTimeFormat('id-ID', {
                month: 'short',
                timeZone: 'Asia/Jakarta'
            }).format(d),
            in: 0,
            out: 0
        });
    }

    const pemasukan = state.data.transactions || [];
    const pengeluaran = state.data.expenses || [];

    for (const t of pemasukan) {
        if (
            t.status !== 'Terverifikasi' ||
            t.kind !== 'Pemasukan'
        ) continue;

        const key = String(t.created_at || '').slice(0, 7);
        const m = months.find(x => x.key === key);

        if (m) {
            m.in += Number(t.amount) || 0;
        }
    }

    for (const t of pengeluaran) {
        if (t.status !== 'Terverifikasi') continue;

        const key = String(t.created_at || '').slice(0, 7);
        const m = months.find(x => x.key === key);

        if (m) {
            m.out += Number(t.amount) || 0;
        }
    }

    const max = Math.max(
        1,
        ...months.flatMap(m => [m.in, m.out])
    );

    return `
        <div class="chart-legend">
            <span>
                <i class="legend-income"></i>
                Pemasukan
            </span>
            <span>
                <i class="legend-expense"></i>
                Pengeluaran
            </span>
        </div>

        <div class="bar-chart">
            ${months.map(m => `
                <div class="bar-group">
                    <div class="bar-pair">
                        <div
                            class="bar income"
                            title="Pemasukan: ${rupiah(m.in)}"
                            style="height:${Math.max(2, m.in / max * 100)}%"
                        ></div>

                        <div
                            class="bar expense"
                            title="Pengeluaran: ${rupiah(m.out)}"
                            style="height:${Math.max(2, m.out / max * 100)}%"
                        ></div>
                    </div>

                    <span class="bar-label">
                        ${m.label}
                    </span>
                </div>
            `).join('')}
        </div>

        <div class="chart-details">
            ${months.map(m => `
                <div class="chart-detail-row">
                    <b>${m.label}</b>
                    <span class="income-text">
                        +${rupiah(m.in)}
                    </span>
                    <span class="expense-text">
                        -${rupiah(m.out)}
                    </span>
                </div>
            `).join('')}
        </div>
    `;
}


/* =========================================================
   07. DASHBOARD DAN TABEL TAGIHAN
   ========================================================= */

function dashboard() {
    const r = state.data.report;
    const s = state.data.stats;

    return `
        <div class="welcome">
            <div>
                <div class="eyebrow">OVERVIEW · ${dateWIB()}</div>
                <h1>Halo, ${esc(state.user.name.split(' ')[0])} ✳</h1>
                <p>Ini ringkasan keuangan ruang kas kamu.</p>
            </div>

            <div class="actions">
                ${state.space.role === 'Bendahara'
                    ? '<button class="btn btn-primary" id="quickBill">+ Buat tagihan</button>'
                    : ''}
            </div>
        </div>

        <div class="stats">
            <div class="stat-card">
                <small>Total saldo</small>
                <strong>${rupiah(r.saldo)}</strong>
                <span>Saldo terverifikasi</span>
            </div>

            <div class="stat-card">
                <small>Total pemasukan</small>
                <strong>${rupiah(r.pemasukan)}</strong>
                <span>Transaksi masuk</span>
            </div>

            <div class="stat-card">
                <small>Total pengeluaran</small>
                <strong>${rupiah(r.pengeluaran)}</strong>
                <span>Penggunaan dana</span>
            </div>

            <div class="stat-card">
                <small>Tagihan belum lunas</small>
                <strong>${s.unpaid}</strong>
                <span>${s.members} anggota dalam ruang kas</span>
            </div>
        </div>

        <div class="dashboard-grid">
            <div class="panel">
                <h3>Arus kas</h3>
                <p class="muted">
                    Ringkasan enam bulan terakhir · angka dalam rupiah
                </p>
                ${chart()}
            </div>

            <div>
                <div class="balance">
                    <small>SALDO KAS SAAT INI</small>
                    <strong>${rupiah(r.saldo)}</strong>
                    <span>Keuangan ruang ${esc(state.space.name)}</span>
                </div>

                <div class="mini-stats">
                    <div>
                        <small>Menunggu verifikasi</small>
                        <b>${s.pending} transaksi</b>
                    </div>

                    <div>
                        <small>Jumlah anggota</small>
                        <b>${s.members} orang</b>
                    </div>
                </div>
            </div>
        </div>

        <div class="panel table-panel">
            <div class="table-head">
                <h3>Tagihan terbaru</h3>
                <button class="btn btn-light" id="seeBills">
                    Lihat semua
                </button>
            </div>

            ${billTable(state.data.bills.slice(0, 5))}
        </div>
    `;
}

function billTable(rows) {
    if (!rows.length) {
        return '<div class="empty">Belum ada tagihan.</div>';
    }

    return `
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>KETERANGAN</th>
                        <th>NOMINAL</th>
                        <th>JATUH TEMPO</th>
                        <th>METODE PEMBAYARAN</th>
                        <th>STATUS</th>
                        <th></th>
                    </tr>
                </thead>

                <tbody>
                    ${rows.map(b => `
                        <tr>
                            <td>
                                <b>${esc(b.description)}</b>
                                ${b.member_name
                                    ? `<small>${esc(b.member_name)}</small>`
                                    : ''}
                            </td>

                            <td>${rupiah(b.amount)}</td>
                            <td>${esc(b.due || '-')}</td>

                            <td>
                               ${esc(
                                    b.payment_method_name ||
                                    state.data.transactions.find(
                                        t => t.bill_id === b.id
                                    )?.payment_method_name ||
                                    'Lihat instruksi bendahara'
                                )}

                                ${b.payment_method_details
                                    ? `<small>
                                        ${esc(b.payment_method_details)}
                                        ${b.payment_account_name
                                            ? ' · ' + esc(b.payment_account_name)
                                            : ''}
                                    </small>`
                                    : ''}
                            </td>

                            <td>
                                <span class="status ${
                                    b.status === 'Lunas'
                                        ? 'ok'
                                        : b.status === 'Menunggu Verifikasi'
                                            ? 'wait'
                                            : ''
                                }">
                                    ${esc(b.status)}
                                </span>
                            </td>

                            
                            <td>
                                <div class="row-actions">
                                    ${
                                        b.status !== 'Lunas' &&
                                        (
                                            state.space.role !== 'Bendahara' ||
                                            b.user_id === state.user.id
                                        )
                                            ? `<button class="btn btn-light" data-pay="${b.id}">
                                                Bayar
                                            </button>`
                                            : ''
                                    }

                                    ${
                                        state.space.role === 'Bendahara'
                                            ? `<button
                                                class="btn btn-light reject"
                                                data-delete-bill="${b.id}"
                                            >
                                                Hapus
                                            </button>`
                                            : ''
                                    }
                                </div>
                            </td>

                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

/* =========================================================
   08. HALAMAN TAGIHAN DAN ANGGOTA
   ========================================================= */

function billsPage() {
    const admin = state.space.role === 'Bendahara';

    return `
        ${pageHead(
            'Tagihan',
            'Kelola dan pantau pembayaran iuran.',
            admin
                ? '<button class="btn btn-primary" id="quickBill">+ Buat tagihan</button><button class="btn btn-light" id="bulkBill">Tagih semua anggota</button>'
                : ''
        )}

        <div class="panel">
            ${billTable(state.data.bills)}
        </div>
    `;
}

function membersPage() {
    return `
        ${pageHead(
            'Anggota',
            'Daftar pengguna yang tergabung dalam ruang kas.',
            '<button class="btn btn-primary" id="addMember">+ Tambah anggota</button>'
        )}

        ${
            state.space.role === 'Bendahara'
                ? `
                    <div class="panel" style="margin-bottom:20px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap;">
                            <div>
                                <div style="font-weight:700; margin-bottom:6px;">
                                    Kode Undangan Ruang Kas
                                </div>
                                <div style="color:var(--muted); font-size:13px;">
                                    Bagikan kode ini kepada anggota agar mereka bisa bergabung.
                                </div>
                                <div style="font-size:24px; font-weight:800; letter-spacing:3px; margin-top:12px;">
                                    ${esc(state.space.invite_code || '-')}
                                </div>
                            </div>

                            <button
                                class="btn btn-primary"
                                id="copyInviteCode"
                            >
                                Salin Kode
                            </button>
                        </div>
                    </div>
                `
                : ''
        }

        <div class="panel table-panel">
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>NAMA</th>
                            <th>USERNAME</th>
                            <th>PERAN</th>
                            <th>BERGABUNG</th>
                            <th></th>
                        </tr>
                    </thead>

                    <tbody>
                        ${state.data.members.map(m => `
                            <tr>
                                <td><b>${esc(m.name)}</b></td>
                                <td>@${esc(m.username)}</td>
                                <td>${esc(m.role)}</td>
                                <td>${esc((m.joined_at || '').slice(0, 10))}</td>

                                <td>
                                    ${m.role === 'Anggota'
                                        ? `<button class="btn btn-danger" data-remove="${m.id}">
                                            Hapus
                                           </button>`
                                        : ''}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}


/* =========================================================
   09. HALAMAN PENGELUARAN DAN VERIFIKASI
   ========================================================= */

function expensesPage() {
    const rows = state.data.expenses || [];

    return `
        ${pageHead(
            'Pengeluaran',
            'Catatan penggunaan dana yang dapat dilihat seluruh anggota.',
            state.space.role === 'Bendahara'
                ? '<button class="btn btn-primary" id="addExpense">+ Catat pengeluaran</button>'
                : ''
        )}

        <div class="panel">
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>KETERANGAN</th>
                            <th>DICATAT OLEH</th>
                            <th>NOMINAL</th>
                            <th>TANGGAL</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            rows.length
                                ? rows.map(x => `
                                    <tr>
                                        <td>${esc(x.description)}</td>
                                        <td>${esc(x.member_name || '-')}</td>
                                        <td>${rupiah(x.amount)}</td>
                                        <td>
                                            ${esc(
                                                (x.created_at || '')
                                                    .replace('T', ' ')
                                                    .slice(0, 16)
                                            )}
                                        </td>
                                    </tr>
                                `).join('')
                                : `<tr>
                                    <td colspan="4" class="empty">
                                        Belum ada pengeluaran.
                                    </td>
                                   </tr>`
                        }
                    </tbody>
                </table>
            </div>
        </div>
    `;
}


function verifyPage() {
    const rows = state.data.transactions.filter(
        t => t.status === 'Menunggu Verifikasi'
    );

    return `
        ${pageHead(
            'Verifikasi pembayaran',
            'Periksa pembayaran yang diajukan anggota.'
        )}

        <div class="panel">
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>ANGGOTA</th>
                            <th>KETERANGAN</th>
                            <th>METODE</th>
                            <th>NOMINAL</th>
                            <th>CATATAN</th>
                            <th>BUKTI PEMBAYARAN</th>
                            <th>AKSI</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            rows.length
                                ? rows.map(t => `
                                    <tr>
                                        <td>${esc(t.member_name || '-')}</td>
                                        <td>${esc(t.description)}</td>
                                        <td>${esc(t.payment_method_name || '-')}</td>
                                        <td>${rupiah(t.amount)}</td>
                                        <td>${esc(t.payment_note || '-')}</td>

                                        <td>
                                            ${
                                                t.proof_image
                                                    ? `
                                                        <a
                                                            href="/static/${encodeURI(t.proof_image)}"
                                                            target="_blank"
                                                            rel="noopener"
                                                        >
                                                            <img
                                                                src="/static/${encodeURI(t.proof_image)}"
                                                                alt="Bukti pembayaran"
                                                                style="
                                                                    width:90px;
                                                                    height:90px;
                                                                    object-fit:cover;
                                                                    border-radius:10px;
                                                                    border:1px solid var(--line);
                                                                    cursor:pointer;
                                                                "
                                                            >
                                                        </a>
                                                    `
                                                    : '<small>Pembayaran tunai — tanpa foto</small>'
                                            }
                                        </td>

                                        <td>
                                            <div class="row-actions">
                                                <button data-approve="${t.id}">
                                                    Terima
                                                </button>

                                                <button
                                                    class="reject"
                                                    data-reject="${t.id}"
                                                >
                                                    Tolak
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')
                                : `<tr>
                                    <td colspan="7" class="empty">
                                        Tidak ada pembayaran menunggu.
                                    </td>
                                   </tr>`
                        }
                    </tbody>
                </table>
            </div>
        </div>
    `;
}



/* =========================================================
   10. HALAMAN LAPORAN DAN PENGATURAN
   ========================================================= */



function reportPage() {
    const transactions = state.data.transactions || [];
    const expenses = state.data.expenses || [];

    const currentDate = new Date();

    const currentMonth = [
        currentDate.getFullYear(),
        String(currentDate.getMonth() + 1).padStart(2, '0')
    ].join('-');

    const getMonth = t =>
        String(t.created_at || '').slice(0, 7);

    const pemasukanSemua = transactions.filter(t =>
        t.kind === 'Pemasukan' &&
        t.status === 'Terverifikasi'
    );

    const pengeluaranSemua = expenses.filter(t =>
        t.status === 'Terverifikasi'
    );

    const currentYear = currentDate.getFullYear();

    const monthKeys = Array.from(
        { length: 12 },
        (_, i) => {
            const month = String(i + 1).padStart(2, '0');
            return `${currentYear}-${month}`;
        }
    ).reverse();

    if (
        !state.reportMonth ||
        !monthKeys.includes(state.reportMonth)
    ) {
        state.reportMonth = currentMonth;
    }

    const selectedMonth = state.reportMonth;

    const monthDate = new Date(
        selectedMonth + '-01T00:00:00'
    );

    const monthLabel = monthDate.toLocaleDateString(
        'id-ID',
        {
            month: 'long',
            year: 'numeric'
        }
    );

    const pemasukan = pemasukanSemua
        .filter(t => getMonth(t) === selectedMonth)
        .sort((a, b) =>
            new Date(b.created_at) - new Date(a.created_at)
        );

    const pengeluaran = pengeluaranSemua
        .filter(t => getMonth(t) === selectedMonth)
        .sort((a, b) =>
            new Date(b.created_at) - new Date(a.created_at)
        );

    const totalPemasukan = pemasukan.reduce(
        (sum, t) => sum + Number(t.amount || 0),
        0
    );

    const totalPengeluaran = pengeluaran.reduce(
        (sum, t) => sum + Number(t.amount || 0),
        0
    );

    const totalTransaksi =
        pemasukan.length + pengeluaran.length;

    const formatWaktu = value => {
        if (!value) return '-';

        const date = new Date(value);

        if (isNaN(date.getTime())) return esc(value);

        return date.toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
    };

    return `
        ${pageHead(
            'Laporan keuangan',
            'Rincian pemasukan dan pengeluaran ruang kas.'
        )}

        <div class="stats">
            <div class="stat-card">
                <small>Pemasukan · ${monthLabel}</small>
                <strong>${rupiah(totalPemasukan)}</strong>
            </div>

            <div class="stat-card">
                <small>Pengeluaran · ${monthLabel}</small>
                <strong>${rupiah(totalPengeluaran)}</strong>
            </div>

            <div class="stat-card">
                <small>Saldo bulan ini</small>
                <strong>${rupiah(totalPemasukan - totalPengeluaran)}</strong>
            </div>

            <div class="stat-card">
                <small>Total transaksi</small>
                <strong>${totalTransaksi}</strong>
            </div>
        </div>

        <div class="panel">
            <h3>Grafik arus kas</h3>
            ${chart()}
        </div>

        <div class="panel">
            <div class="field">
                <label>Pilih periode laporan</label>

                <select id="reportMonth">
                    ${monthKeys.map(key => {
                        const d = new Date(key + '-01T00:00:00');

                        const label = d.toLocaleDateString(
                            'id-ID',
                            {
                                month: 'long',
                                year: 'numeric'
                            }
                        );

                        return `
                            <option
                                value="${key}"
                                ${key === selectedMonth ? 'selected' : ''}
                            >
                                ${label}
                            </option>
                        `;
                    }).join('')}
                </select>
            </div>
        </div>

        <div class="panel table-panel">
            <div class="table-head">
                <div>
                    <h3>Rincian pemasukan</h3>
                    <p class="muted">
                        Pemasukan terverifikasi · ${monthLabel}
                    </p>
                </div>

                <strong style="color:var(--success);">
                    ${rupiah(totalPemasukan)}
                </strong>
            </div>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>TANGGAL & JAM</th>
                            <th>DARI ANGGOTA</th>
                            <th>KETERANGAN</th>
                            <th>METODE PEMBAYARAN</th>
                            <th>NOMINAL</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            pemasukan.length
                                ? pemasukan.map(t => `
                                    <tr>
                                        <td>${formatWaktu(t.created_at)}</td>
                                        <td>
                                            <b>${esc(t.member_name || 'Pengguna')}</b>
                                        </td>
                                        <td>${esc(t.description || '-')}</td>
                                        <td>
                                            ${esc(t.payment_method_name || 'Tidak dicantumkan')}
                                        </td>
                                        <td>
                                            <b style="color:var(--success);">
                                                +${rupiah(t.amount)}
                                            </b>
                                        </td>
                                    </tr>
                                `).join('')
                                : `
                                    <tr>
                                        <td colspan="5">
                                            <div class="empty">
                                                Belum ada pemasukan pada bulan ini.
                                            </div>
                                        </td>
                                    </tr>
                                `
                        }
                    </tbody>
                </table>
            </div>
        </div>

        <div class="panel table-panel">
            <div class="table-head">
                <div>
                    <h3>Rincian pengeluaran</h3>
                    <p class="muted">
                        Pengeluaran terverifikasi · ${monthLabel}
                    </p>
                </div>

                <strong style="color:var(--danger);">
                    ${rupiah(totalPengeluaran)}
                </strong>
            </div>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>TANGGAL & JAM</th>
                            <th>DICATAT OLEH</th>
                            <th>PENGELUARAN UNTUK</th>
                            <th>NOMINAL</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            pengeluaran.length
                                ? pengeluaran.map(t => `
                                    <tr>
                                        <td>${formatWaktu(t.created_at)}</td>
                                        <td>
                                            <b>${esc(t.member_name || 'Pengguna')}</b>
                                        </td>
                                        <td>${esc(t.description || '-')}</td>
                                        <td>
                                            <b style="color:var(--danger);">
                                                -${rupiah(t.amount)}
                                            </b>
                                        </td>
                                    </tr>
                                `).join('')
                                : `
                                    <tr>
                                        <td colspan="4">
                                            <div class="empty">
                                                Belum ada pengeluaran pada bulan ini.
                                            </div>
                                        </td>
                                    </tr>
                                `
                        }
                    </tbody>
                </table>
            </div>
        </div>
    `;
}




function settingsPage() {
    const isBendahara =
        state.space?.role === 'Bendahara' ||
        state.user?.role === 'Bendahara';

    
const usernamePengaturan = `
    <div class="panel" style="margin-bottom:20px">
        <h3>Ganti Username</h3>
        <p class="muted">
            Ubah username akun kamu. Password saat ini diperlukan
            untuk memastikan keamanan akun.
        </p>

        <form id="changeUsernameForm">
            <div class="field">
                <label>Username saat ini</label>
                <input
                    value="${esc(state.user?.username || '')}"
                    disabled
                >
            </div>

            <div class="field">
                <label>Username baru</label>
                <input
                    name="new_username"
                    placeholder="Masukkan username baru"
                    minlength="3"
                    maxlength="30"
                    required
                >
            </div>

            <div class="field">
                <label>Password saat ini</label>
                <input
                    name="password"
                    type="password"
                    placeholder="Masukkan password saat ini"
                    required
                >
            </div>

            <button class="btn btn-primary" type="submit">
                Simpan Username
            </button>
        </form>
    </div>
`;

    const keamananAkun = `
        <div class="panel" ${isBendahara ? 'style="margin-top:20px"' : ''}>
            <h3>Keamanan Akun</h3>
            <p class="muted">
                Hubungkan nomor WhatsApp untuk pemulihan password.
            </p>

            <div class="field">
                <label>Nomor WhatsApp</label>
                <input
                    id="whatsappPhone"
                    type="tel"
                    placeholder="Contoh: 081234567890"
                    value="${esc(state.user?.whatsapp_phone || '')}"
                >
            </div>

            <button class="btn btn-primary" id="requestWhatsappOtp">
                Kirim kode verifikasi
            </button>

            <div class="demo" style="margin-top:14px">
                Status:
                <b>
                    ${Number(state.user?.whatsapp_verified) === 1
                        ? 'Terverifikasi'
                        : 'Belum terverifikasi'}
                </b>
            </div>

            <hr style="border:0;border-top:1px solid var(--line);margin:20px 0">

            <form id="whatsappOtpForm">
                <div class="field">
                    <label>Kode OTP</label>
                    <input name="otp" inputmode="numeric"
                        maxlength="4" placeholder="Masukkan 1234" required>
                </div>

                <button class="btn btn-primary" type="submit">
                    Verifikasi nomor
                </button>
            </form>

            <p class="muted" style="margin-top:12px">
                Mode prototype: kode OTP simulasi adalah 1234.
                Tidak ada pesan WhatsApp sungguhan yang dikirim.
            </p>
        </div>
    `;

    const temaPengaturan = `
        <div class="panel" style="margin-bottom:20px">
            <h3>Tampilan aplikasi</h3>
            <p class="muted">
                Sesuaikan tampilan KasKita One dengan kenyamanan kamu.
            </p>

            <div class="field">
                <label>Tema aplikasi</label>
                <select id="themeSelect">
                    <option value="light"
                        ${document.documentElement.dataset.theme !== 'dark' ? 'selected' : ''}>
                        Light Mode
                    </option>
                    <option value="dark"
                        ${document.documentElement.dataset.theme === 'dark' ? 'selected' : ''}>
                        Dark Mode
                    </option>
                </select>
            </div>
        </div>
    `;

    if (!isBendahara) {
        return `
            ${pageHead(
                'Pengaturan akun',
                'Kelola keamanan dan tampilan akun kamu.'
            )}
            ${usernamePengaturan}
            ${temaPengaturan}
            ${keamananAkun}
        `;
    }

    return `
        ${pageHead(
            'Pengaturan ruang kas',
            'Atur metode pembayaran dan iuran rutin.'
        )}

        ${usernamePengaturan}
        ${temaPengaturan}

        <div class="panel">
            <div class="table-head">
                <h3>Metode pembayaran</h3>
                <button class="btn btn-primary" id="addMethod">
                    + Tambah metode
                </button>
            </div>

            ${
                state.data.payment_methods.map(m => `
                    <div class="switch-card">
                        <span>
                            <b>${esc(m.name)} · ${esc(m.type)}</b>
                            <small>
                                ${esc(m.details || 'Belum ada detail')}
                                ${m.account_name
                                    ? ' · ' + esc(m.account_name)
                                    : ''}
                            </small>
                        </span>

                        <button
                            type="button"
                            class="btn btn-danger"
                            onclick="window.deletePaymentMethod('${m.id}')"
                        >
                            Hapus
                        </button>
                    </div>
                `).join('')
                || '<div class="empty">Belum ada metode pembayaran.</div>'
            }

            <hr style="border:0;border-top:1px solid var(--line);margin:22px 0">

            <h3>Iuran bulanan otomatis</h3>

            <p class="muted">
                Tagihan akan dibuat setiap tanggal 1 untuk semua anggota,
                termasuk bendahara.
            </p>

            <form id="monthlyForm">
                <div class="form-grid">
                    ${moneyField('Nominal iuran', 'amount')}

                    <div class="field">
                        <label>Keterangan</label>
                        <input
                            name="description"
                            value="Iuran Kas Bulanan"
                            required
                        >
                    </div>
                </div>

                <button class="btn btn-primary">
                    Simpan iuran bulanan
                </button>
            </form>
        </div>

        ${keamananAkun}
    `;
}



/* =========================================================
   11. RENDER HALAMAN DAN EVENT HANDLER
   ========================================================= */


function renderPage() {
    if (!state.data || !state.space) return;

    $('#pageTitle').textContent = state.page;
    $('#crumb').textContent = state.page.toUpperCase();

    const pages = {
        Dashboard: dashboard,
        Tagihan: billsPage,
        Anggota: membersPage,
        Pengeluaran: expensesPage,
        Verifikasi: verifyPage,
        Laporan: reportPage,
        Pengaturan: settingsPage
    };

    $('#page').innerHTML = (pages[state.page] || dashboard)();

    bindPage();
}

function bindPage() {
    const on = (id, fn) => {
        const e = $(id);
        if (e) e.onclick = fn;
    };

    on('#seeBills', () => {
        state.page = 'Tagihan';
        nav();
        renderPage();
    });

    on('#quickBill', () => billModal(false));
    on('#bulkBill', () => billModal(true));
    on('#addMember', memberModal);
    on('#addExpense', expenseModal);
    on('#addMethod', methodModal);

    document.querySelectorAll('[data-pay]').forEach(b => {
        b.onclick = () => payModal(b.dataset.pay);
    });

    document.querySelectorAll('[data-delete-bill]').forEach(b => {
        b.onclick = async () => {
            const confirmed = confirm(
                'Yakin ingin menghapus tagihan ini?'
            );

            if (!confirmed) return;

            try {
                await api(
                    '/api/bills/' + b.dataset.deleteBill,
                    'DELETE'
                );

                toast('Tagihan berhasil dihapus');
                await refresh();

            } catch (e) {
                toast(e.message);
            }
        };
    });

    document.querySelectorAll('[data-remove]').forEach(b => {
        b.onclick = async () => {
            if (confirm('Hapus anggota dari ruang kas?')) {
                try {
                    await api(
                        '/api/members/' + b.dataset.remove,
                        'DELETE'
                    );

                    await refresh();
                } catch (e) {
                    toast(e.message);
                }
            }
        };
    });

    document.querySelectorAll('[data-approve]').forEach(b => {
        b.onclick = () => decision(b.dataset.approve, 'approve');
    });

    document.querySelectorAll('[data-reject]').forEach(b => {
        b.onclick = () => decision(b.dataset.reject, 'reject');
    });

    const reportMonth = $('#reportMonth');

    if (reportMonth) {
        reportMonth.onchange = () => {
            state.reportMonth = reportMonth.value;
            renderPage();
        };
    }

    const themeSelect = $('#themeSelect');

if (themeSelect) {
    themeSelect.onchange = () => {
        applyTheme(themeSelect.value);
        toast(
            themeSelect.value === 'dark'
                ? 'Dark Mode aktif'
                : 'Light Mode aktif'
        );
    };
}


const changeUsernameForm = $('#changeUsernameForm');

if (changeUsernameForm) {
    changeUsernameForm.onsubmit = async e => {
        e.preventDefault();

        const p = formData(changeUsernameForm);

        try {
            const result = await api(
                '/api/account/change-username',
                'POST',
                p
            );

            const s = await api('/api/session');
            state.user = s.user;

            toast(result.message || 'Username berhasil diubah!');
            renderPage();

        } catch (err) {
            toast(err.message);
        }
    };
}

    const mf = $('#monthlyForm');

    if (mf) {
        mf.onsubmit = async e => {
            e.preventDefault();

            try {
                await api(
                    '/api/monthly-settings',
                    'POST',
                    formData(mf)
                );

                toast('Pengaturan iuran disimpan');
                await refresh();
            } catch (err) {
                toast(err.message);
            }
        };
    }

const requestWhatsappOtp = $('#requestWhatsappOtp');

if (requestWhatsappOtp) {
    requestWhatsappOtp.onclick = async () => {
        const phone = $('#whatsappPhone').value.trim();

        try {
            const result = await api(
                '/api/whatsapp/request',
                'POST',
                { phone }
            );

            toast('OTP simulasi: ' + result.prototype_otp);
        } catch (err) {
            toast(err.message);
        }
    };
}

const whatsappOtpForm = $('#whatsappOtpForm');

if (whatsappOtpForm) {
    whatsappOtpForm.onsubmit = async e => {
        e.preventDefault();

        const p = formData(whatsappOtpForm);

        try {
            await api(
                '/api/whatsapp/verify',
                'POST',
                p
            );

            const s = await api('/api/session');
            state.user = s.user;

            toast('Nomor WhatsApp berhasil diverifikasi!');
            renderPage();
        } catch (err) {
            toast(err.message);
        }
    };
}

    const copyInviteCode = $('#copyInviteCode');

    if (copyInviteCode) {
        copyInviteCode.onclick = async () => {
            try {
                await navigator.clipboard.writeText(
                    state.space.invite_code
                );

                toast('Kode undangan berhasil disalin!');
            } catch (e) {
                toast('Gagal menyalin kode undangan.');
            }
        };
    }
}


/* =========================================================
   12. FORM TAGIHAN DAN PENAGIHAN MASSAL
   ========================================================= */

function methodOptions() {
    return `
        <option value="">Pilih metode pembayaran</option>
        ${
            state.data.payment_methods.map(m => `
                <option value="${m.id}">
                    ${esc(m.name)} — ${esc(m.type)}
                </option>
            `).join('')
        }
    `;
}



function billModal(bulk) {
    const memberOptions = state.data.members.map(m => `
        <button
            type="button"
            class="member-option"
            data-member-id="${m.id}"
            data-member-name="${esc(m.name)}"
        >
            <b>${esc(m.name)}</b>
            <small>${esc(m.username)} · ${esc(m.role)}</small>
        </button>
    `).join('');

    openModal(`
        <h2>${bulk ? 'Tagih semua anggota' : 'Buat tagihan'}</h2>

        <form id="billForm">
            ${
                bulk
                    ? '<p>Tagihan akan diberikan kepada semua anggota ruang kas, termasuk bendahara.</p>'
                    : `
                        <div class="field">
                            <label>Nama anggota</label>

                            <input
                                type="text"
                                id="memberSearch"
                                placeholder="Ketik nama anggota..."
                                autocomplete="off"
                                required
                            >

                            <input
                                type="hidden"
                                name="user_id"
                                id="selectedMemberId"
                                required
                            >

                            <div
                                id="memberResults"
                                class="member-results"
                            >
                                ${memberOptions}
                            </div>

                            <small id="selectedMemberInfo" class="muted">
                                Pilih anggota dari hasil pencarian.
                            </small>
                        </div>
                    `
            }

            ${moneyField('Keterangan', 'description', 'Iuran Kas', 'text')}
            ${moneyField('Nominal (Rp)', 'amount', '', 'number')}

            <div class="field">
                <label>Jatuh tempo</label>
                <input name="due" type="date">
            </div>

            <button class="btn btn-primary btn-block">
                Buat tagihan
            </button>
        </form>
    `);

    if (!bulk) {
        const search = $('#memberSearch');
        const results = $('#memberResults');
        const selectedId = $('#selectedMemberId');
        const selectedInfo = $('#selectedMemberInfo');

        search.oninput = () => {
            const keyword = search.value.toLowerCase().trim();

            selectedId.value = '';
            selectedInfo.textContent = 'Pilih anggota dari hasil pencarian.';

            results.querySelectorAll('.member-option').forEach(option => {
                const name = option.dataset.memberName.toLowerCase();
                const member = state.data.members.find(
                    m => m.id === option.dataset.memberId
                );

                const username = (member?.username || '').toLowerCase();

                option.style.display =
                    name.includes(keyword) || username.includes(keyword)
                        ? 'flex'
                        : 'none';
            });
        };

        results.querySelectorAll('.member-option').forEach(option => {
            option.onclick = () => {
                search.value = option.dataset.memberName;
                selectedId.value = option.dataset.memberId;

                selectedInfo.textContent =
                    'Anggota dipilih: ' + option.dataset.memberName;

                results.querySelectorAll('.member-option').forEach(item => {
                    item.style.display = 'none';
                });
            };
        });

        search.onfocus = () => {
            results.querySelectorAll('.member-option').forEach(option => {
                option.style.display = 'flex';
            });
        };
    }

    $('#billForm').onsubmit = async e => {
        e.preventDefault();

        const p = formData(e.target);
        p.amount = Number(p.amount);

        if (!bulk && !p.user_id) {
            toast('Pilih anggota dari daftar terlebih dahulu.');
            return;
        }

        try {
            if (bulk) {
                await api('/api/bills/bulk', 'POST', {
                    ...p,
                    all_members: true
                });
            } else {
                await api('/api/bills', 'POST', p);
            }

            closeModal();
            toast('Tagihan berhasil dibuat');

            await refresh();
        } catch (err) {
            toast(err.message);
        }
    };
}



/* =========================================================
   13. FORM TAMBAH ANGGOTA
   ========================================================= */

function memberModal() {
    openModal(`
        <h2>Tambah anggota</h2>

        <p>
            Masukkan username pengguna yang sudah memiliki akun
            KasKita One.
        </p>

        <form id="memberForm">
            ${moneyField('Username terdaftar', 'username', '', 'text')}

            <button class="btn btn-primary btn-block">
                Tambahkan anggota
            </button>
        </form>
    `);

    $('#memberForm').onsubmit = async e => {
        e.preventDefault();

        try {
            await api(
                '/api/members',
                'POST',
                formData(e.target)
            );

            closeModal();
            toast('Anggota berhasil ditambahkan');

            await refresh();
        } catch (err) {
            toast(err.message);
        }
    };
}


/* =========================================================
   14. FORM PEMBAYARAN TAGIHAN
   ========================================================= */


function payModal(id) {
    const bill = state.data.bills.find(b => b.id === id);
    const methods = state.data.payment_methods;

    openModal(`
        <h2>Bayar tagihan</h2>

        <p>
            ${esc(bill?.description || 'Tagihan')}
            · <b>${rupiah(bill?.amount)}</b>
        </p>

        <form id="payForm">
            <div class="field">
                <label>Metode pembayaran</label>
                <select name="payment_method_id" id="payMethodSelect" required>
                    ${methodOptions()}
                </select>
            </div>

            <div id="paymentMethodInfo"></div>

            <div class="field">
                <label>Catatan</label>
                <input
                    name="payment_note"
                    placeholder="Contoh: transfer dari rekening ..."
                >
            </div>

            <button class="btn btn-primary btn-block">
                Kirim pembayaran
            </button>
        </form>
    `);

    const select = $('#payMethodSelect');
    const info = $('#paymentMethodInfo');

    function showPaymentInfo() {
        const method = methods.find(
            m => m.id === select.value
        );

        if (!method) {
            info.innerHTML = '';
            return;
        }

        const qrImage = method.qr_image;
        const isCash = String(method.type || '').toLowerCase() === 'tunai';

        info.innerHTML = `
            <div class="switch-card">
                <span>
                    <b>${esc(method.name)}</b>
                    <small>
                        ${esc(method.details || '')}
                        ${method.account_name
                            ? ' · ' + esc(method.account_name)
                            : ''}
                    </small>
                </span>
            </div>

            ${
                qrImage
                    ? `
                        <div style="text-align:center; margin:16px 0;">
                            <p><b>Scan QRIS untuk membayar</b></p>
                            <img
                                src="/static/${encodeURI(qrImage)}"
                                alt="Kode QRIS"
                                style="
                                    width:100%;
                                    max-width:280px;
                                    max-height:320px;
                                    object-fit:contain;
                                    border:1px solid #e5e5e5;
                                    border-radius:12px;
                                    padding:8px;
                                "
                            >
                        </div>
                    `
                    : ''
            }

            ${
                isCash
                    ? `
                        <div class="switch-card">
                            <span>
                                <b>Pembayaran tunai</b>
                                <small>Tidak perlu mengunggah bukti pembayaran.</small>
                            </span>
                        </div>
                    `
                    : `
                        <div class="field">
                            <label>Upload bukti pembayaran *</label>
                            <input
                                type="file"
                                name="proof_image"
                                id="proofImage"
                                accept="image/png,image/jpeg,image/webp"
                                required
                            >
                            <small>Format PNG, JPG, JPEG, atau WEBP. Maksimal 5 MB.</small>
                        </div>
                    `
            }
        `;
    }

    select.onchange = showPaymentInfo;
    showPaymentInfo();

    $('#payForm').onsubmit = async e => {
        e.preventDefault();

        try {
            const data = new FormData(e.target);

            await api(
                '/api/bills/' + id + '/pay',
                'POST',
                data
            );

            closeModal();
            toast('Pembayaran dikirim untuk diverifikasi');

            await refresh();
        } catch (err) {
            toast(err.message);
        }
    };
}



/* =========================================================
   15. FORM PENGELUARAN DAN METODE PEMBAYARAN
   ========================================================= */

function expenseModal() {
    openModal(`
        <h2>Catat pengeluaran</h2>

        <form id="expenseForm">
            ${moneyField('Keterangan', 'description', '', 'text')}
            ${moneyField('Nominal (Rp)', 'amount')}

            <button class="btn btn-primary btn-block">
                Simpan pengeluaran
            </button>
        </form>
    `);

    $('#expenseForm').onsubmit = async e => {
        e.preventDefault();

        const p = formData(e.target);
        p.amount = Number(p.amount);

        try {
            await api('/api/expenses', 'POST', p);

            closeModal();
            await refresh();
        } catch (err) {
            toast(err.message);
        }
    };
}


function methodModal() {
    openModal(`
        <h2>Tambah metode pembayaran</h2>

        <form id="methodForm">
            ${moneyField('Nama metode', 'name', '', 'text')}

            <div class="field">
                <label>Jenis</label>
                <select name="type" id="methodType">
                    <option>QRIS</option>
                    <option>Transfer Bank</option>
                    <option>Tunai</option>
                    <option>E-Wallet</option>
                    <option>Lainnya</option>
                </select>
            </div>

            <div class="field">
                <label>Nomor rekening / detail</label>
                <input name="details">
            </div>

            <div class="field">
                <label>Atas nama</label>
                <input name="account_name">
            </div>

            <div class="field" id="qrisUploadField">
                <label>Foto QRIS</label>
                <input
                    type="file"
                    name="qr_image"
                    id="qrisImage"
                    accept="image/png,image/jpeg,image/webp"
                    required
                >
                <small>Format PNG, JPG, JPEG, WEBP. Maksimal 5 MB.</small>

                <div id="qrisPreview" style="display:none; margin-top:12px;">
                    <img
                        id="qrisPreviewImage"
                        style="max-width:220px; max-height:220px; object-fit:contain; border-radius:10px;"
                    >
                </div>
            </div>

            <button class="btn btn-primary btn-block">
                Simpan metode
            </button>
        </form>
    `);


    const form = $('#methodForm');
    const type = $('#methodType');
    const uploadField = $('#qrisUploadField');
    const imageInput = $('#qrisImage');
    const preview = $('#qrisPreview');
    const previewImage = $('#qrisPreviewImage');

    function updateQrisField() {
        const isQris = type.value.toLowerCase() === 'qris';

        uploadField.style.display = isQris ? '' : 'none';
        imageInput.required = isQris;

        if (!isQris) {
            imageInput.value = '';
            preview.style.display = 'none';
            previewImage.removeAttribute('src');
        }
    }

    type.onchange = updateQrisField;
    updateQrisField();

    imageInput.onchange = () => {
        const file = imageInput.files[0];

        if (!file) {
            preview.style.display = 'none';
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            toast('Ukuran gambar maksimal 5 MB.');
            imageInput.value = '';
            preview.style.display = 'none';
            return;
        }

        previewImage.src = URL.createObjectURL(file);
        preview.style.display = 'block';
    };

    form.onsubmit = async e => {
        e.preventDefault();

        try {
            const data = new FormData(form);

            await api(
                '/api/payment-methods',
                'POST',
                data
            );

            closeModal();
            await refresh();
        } catch (err) {
            toast(err.message);
        }
    };
}

async function deletePaymentMethod(id) {
    if (!confirm('Yakin ingin menghapus metode pembayaran ini?')) {
        return;
    }

    try {
        await api(
            '/api/payment-methods/' + id,
            'DELETE'
        );

        toast('Metode pembayaran berhasil dihapus.');
        await refresh();
    } catch (err) {
        toast(err.message);
    }
}

window.deletePaymentMethod = deletePaymentMethod;

/* =========================================================
   16. VERIFIKASI, REFRESH, DAN INISIALISASI
   ========================================================= */

async function decision(id, choice) {
    try {
        await api(
            `/api/payments/${id}/${choice}`,
            'POST',
            {}
        );

        toast(
            choice === 'approve'
                ? 'Pembayaran diverifikasi'
                : 'Pembayaran ditolak'
        );

        await refresh();
    } catch (e) {
        toast(e.message);
    }
}

async function refresh() {
    const d = await api('/api/data');

    state.data = d;
    state.space = d.space;

    renderPage();
    nav();
}

async function boot() {
    try {
        const s = await api('/api/session');

        if (!s.authenticated) {
            auth();
            return;
        }

        state.user = s.user;
        state.spaces = s.spaces;
        state.space = s.active_space;

        if (!state.space) {
            shell();
            spaceModal();
            return;
        }

        const d = await api('/api/data');

        state.data = d;
        state.space = d.space;

        shell();
        renderPage();

    } catch (e) {
        toast(e.message);
        auth();
    }
}


/* =========================================================
   17. JALANKAN APLIKASI
   ========================================================= */

document.addEventListener('DOMContentLoaded', boot);

