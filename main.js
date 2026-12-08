document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initSmoothScroll();
    initStickyNav();
    initScrollSpy();
    initReveal();
    const path = window.location.pathname;
    if (document.getElementById('disclosure-explorer')) {
        loadVulnerabilities();
    }
    if (path.endsWith('blog.html') || path.endsWith('/blog')) {
        loadBlog();
    }
});

function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Fade in a translucent bottom border on the sticky nav once the page is scrolled.
function initStickyNav() {
    const nav = document.querySelector('.nav');
    if (!nav) return;
    const update = () => nav.classList.toggle('scrolled', window.scrollY > 6);
    update();
    window.addEventListener('scroll', update, { passive: true });
}

// Highlight the nav link for whichever section is crossing the middle of the viewport.
function initScrollSpy() {
    const links = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
    if (!links.length) return;
    const pairs = links
        .map(link => {
            const sec = document.getElementById(link.getAttribute('href').slice(1));
            return sec ? { link, sec } : null;
        })
        .filter(Boolean);
    if (!pairs.length) return;

    let active = null;
    const setActive = link => {
        if (active === link) return;
        if (active) active.classList.remove('active');
        active = link;
        if (link) link.classList.add('active');
    };

    const io = new IntersectionObserver(entries => {
        const visible = entries
            .filter(e => e.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length) {
            const pair = pairs.find(p => p.sec === visible[0].target);
            if (pair) setActive(pair.link);
        }
    }, { rootMargin: '-35% 0px -55% 0px', threshold: [0, 0.05, 0.1] });

    pairs.forEach(p => io.observe(p.sec));
}

// Observe targets and add `.in` as they scroll into view (CSS handles the fade-up).
function revealAll(targets) {
    if (prefersReducedMotion()) return;
    const io = new IntersectionObserver((entries, obs) => {
        entries.forEach(e => {
            if (e.isIntersecting) {
                e.target.classList.add('in');
                obs.unobserve(e.target);
            }
        });
    }, { threshold: 0, rootMargin: '0px 0px -5% 0px' });
    targets.forEach(t => io.observe(t));
}

function initReveal() {
    revealAll(document.querySelectorAll('.hero-text, section.block'));
}

function initTheme() {
    const saved = localStorage.getItem('theme') || 'light';
    applyTheme(saved);
    const btn = document.getElementById('theme-toggle');
    if (btn) {
        btn.addEventListener('click', () => {
            const cur = document.documentElement.getAttribute('data-theme') || 'light';
            const next = cur === 'dark' ? 'light' : 'dark';
            localStorage.setItem('theme', next);
            applyTheme(next);
        });
    }
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
}

function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    });
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

async function loadBlog() {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('post');
    const container = document.getElementById('blog-content');
    const titleEl = document.getElementById('page-title');
    const subEl = document.getElementById('page-sub');
    if (!container) return;

    try {
        const response = await fetch('posts.json');
        const data = await response.json();
        const posts = (data.posts || []).slice().sort((a, b) =>
            (b.date || '').localeCompare(a.date || ''));

        if (slug) {
            const post = posts.find(p => p.slug === slug);
            if (!post) {
                container.innerHTML = '<p class="blog-empty">Post not found.</p>';
                return;
            }
            const md = await fetch(`posts/${post.slug}.md`).then(r => r.text());
            if (titleEl) titleEl.textContent = post.title;
            if (subEl) subEl.textContent = post.date || '';
            container.innerHTML = `
                <article class="blog-post">
                    ${typeof marked !== 'undefined' ? marked.parse(md) : `<pre>${escapeHtml(md)}</pre>`}
                    <p class="blog-back"><a href="blog.html">← all posts</a></p>
                </article>
            `;
            return;
        }

        if (posts.length === 0) {
            if (subEl) subEl.textContent = 'coming soon';
            container.innerHTML = '<p class="blog-empty">No posts yet.</p>';
            return;
        }

        if (subEl) subEl.textContent = `${posts.length} post${posts.length === 1 ? '' : 's'}`;
        container.innerHTML = `
            <ul class="list">
                ${posts.map(p => `
                    <li>
                        <div class="when">${escapeHtml(p.date || '')}</div>
                        <div class="what">
                            <a href="blog.html?post=${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a>
                            ${p.summary ? `<span class="venue">${escapeHtml(p.summary)}</span>` : ''}
                        </div>
                    </li>
                `).join('')}
            </ul>
        `;
    } catch (err) {
        console.error('Failed to load blog:', err);
        container.innerHTML = '<p class="blog-empty">Failed to load posts.</p>';
    }
}

const severityOrder = new Map([['critical', 4], ['high', 3], ['medium', 2], ['low', 1]]);
const vendorLogos = new Map([
    ['microsoft', '/assets/microsoft.png'],
    ['apple', '/assets/apple.svg']
]);

function renderVendorLabel(vendor) {
    const name = vendor.id === 'enterprise' ? 'Enterprise' : vendor.name;
    const logo = vendorLogos.get(vendor.logo);
    const icon = logo
        ? `<img class="vendor-logo vendor-logo--${vendor.logo}" src="${logo}" alt="" width="16" height="16">`
        : '';
    return `<span class="vendor-label">${icon}${escapeHtml(name)}</span>`;
}

function renderDisclosureRow(row) {
    const cve = escapeHtml(row.cve);
    const link = /^https?:\/\//i.test(row.url)
        ? `<a href="${escapeHtml(row.url)}" target="_blank" rel="noopener">${cve}</a>`
        : cve;
    const description = row.description
        ? `<span class="disclosure-description">${escapeHtml(row.description)}</span>`
        : '';
    const vendor = renderVendorLabel(row.vendor);
    return `
        <tr>
            <td class="disclosure-id">${link}</td>
            <td>
                <span class="disclosure-title">${escapeHtml(row.title)}</span>
                ${description}
                <span class="disclosure-mobile-vendor">${vendor}</span>
            </td>
            <td class="disclosure-vendor">${vendor}</td>
            <td class="disclosure-severity"><span class="badge ${row.severity}">${row.severity}</span></td>
        </tr>
    `;
}

function showDisclosureExplorer(explorer, vendors) {
    const pageSize = 12;
    const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    const compareCve = (a, b) => collator.compare(a.cve, b.cve);
    const compare = {
        cve: compareCve,
        title: (a, b) => collator.compare(a.title, b.title),
        vendor: (a, b) => collator.compare(a.vendor.name, b.vendor.name),
        severity: (a, b) => (severityOrder.get(a.severity) || 0) - (severityOrder.get(b.severity) || 0)
    };
    const entries = vendors.flatMap(vendor => vendor.vulnerabilities.map(vuln => ({
        ...vuln,
        vendor,
        hasCve: /^CVE-\d{4}-\d{4,}$/.test(vuln.cve),
        severity: severityOrder.has(vuln.severity) ? vuln.severity : 'unrated',
        searchText: [vuln.cve, vuln.title, vuln.description, vendor.name, ...(vuln.tags || [])]
            .join(' ').toLowerCase()
    })));
    const filters = explorer.querySelector('#vendor-filters');
    const search = explorer.querySelector('#disclosure-search');
    const table = explorer.querySelector('#disclosure-table');
    const rows = explorer.querySelector('#disclosure-rows');
    const range = explorer.querySelector('#disclosure-range');
    const empty = explorer.querySelector('#disclosure-empty');
    const pagination = explorer.querySelector('#disclosure-page-buttons');
    const previous = explorer.querySelector('#disclosure-prev');
    const next = explorer.querySelector('#disclosure-next');
    const sortButtons = [...table.querySelectorAll('[data-sort]')];
    let activeVendor = '';
    let sortKey = 'cve';
    let descending = true;
    let page = 0;

    filters.innerHTML = '<button type="button" data-vendor="">All vendors</button>' +
        vendors.map(vendor => `<button type="button" data-vendor="${escapeHtml(vendor.id)}">${renderVendorLabel(vendor)}</button>`).join('');
    const vendorButtons = [...filters.querySelectorAll('[data-vendor]')];

    function render() {
        const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const matches = entries.filter(row =>
            (!activeVendor || row.vendor.id === activeVendor) &&
            terms.every(term => row.searchText.includes(term))
        );
        matches.sort((a, b) => {
            if (sortKey === 'cve' && a.hasCve !== b.hasCve) return Number(b.hasCve) - Number(a.hasCve);
            const comparison = compare[sortKey](a, b);
            return (descending ? -comparison : comparison) || compareCve(b, a);
        });

        const start = page * pageSize;
        const end = Math.min(start + pageSize, matches.length);
        rows.innerHTML = matches.slice(start, end).map(renderDisclosureRow).join('');
        table.hidden = !matches.length;
        empty.hidden = Boolean(matches.length);
        const hasPages = matches.length > pageSize;
        const total = `${matches.length} disclosure${matches.length === 1 ? '' : 's'}`;
        range.textContent = hasPages ? `${start + 1}–${end} of ${total}` : total;
        pagination.hidden = !hasPages;
        previous.disabled = page === 0;
        next.disabled = end >= matches.length;
        vendorButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.vendor === activeVendor));
        sortButtons.forEach(button => {
            const header = button.closest('th');
            if (button.dataset.sort === sortKey) {
                header.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
            } else {
                header.removeAttribute('aria-sort');
            }
        });
    }

    function firstPage() {
        page = 0;
        render();
    }

    vendorButtons.forEach(button => button.addEventListener('click', () => {
        activeVendor = button.dataset.vendor;
        firstPage();
    }));
    search.addEventListener('input', firstPage);
    sortButtons.forEach(button => button.addEventListener('click', () => {
        const key = button.dataset.sort;
        descending = key === sortKey ? !descending : key === 'cve' || key === 'severity';
        sortKey = key;
        firstPage();
    }));

    function turnPage(step) {
        page += step;
        render();
        table.focus({ preventScroll: true });
        table.scrollIntoView({ block: 'start' });
    }

    previous.addEventListener('click', () => turnPage(-1));
    next.addEventListener('click', () => turnPage(1));
    render();
    explorer.hidden = false;
    return entries.filter(row => row.hasCve).length;
}

async function loadVulnerabilities() {
    const summary = document.getElementById('disclosure-summary');
    try {
        const response = await fetch('/vulnerabilities.json');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { vendors } = await response.json();
        const count = showDisclosureExplorer(document.getElementById('disclosure-explorer'), vendors);
        summary.textContent = `${count} CVEs · ${vendors.length} vendors`;
    } catch (error) {
        console.error('Failed to load vulnerabilities:', error);
        summary.textContent = 'Could not load disclosures. Refresh to try again.';
    }
}
