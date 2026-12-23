const el = document.getElementById('version');
if (el) el.textContent = `v${__APP_VERSION__} (${__APP_COMMIT__}) · ${__APP_BUILD_DATE__}`;
