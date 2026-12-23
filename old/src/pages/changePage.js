export function initThemeToggle() {
    const themeBtn = document.getElementById('themeToggle');

    let dark = localStorage.getItem('dark') === 'true';

    // Áp dụng ngay khi load
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    themeBtn.textContent = dark ? '🌙' : '☀️';

    themeBtn.addEventListener('click', () => {
        dark = !dark;
        document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
        themeBtn.textContent = dark ? '🌙' : '☀️';
        localStorage.setItem('dark', dark);
    });

}