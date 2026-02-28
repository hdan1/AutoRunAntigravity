(function() {
    const CLICK_DELAY = 1500;
    const CHECK_SPEED = 2000;
    const MAX_ACTIONS = 200;

    if (window.__autoRunInterval) {
        clearInterval(window.__autoRunInterval);
        console.log("🔄 Restarting Auto-Run...");
    }
    window.__autoRunCount = 0;

    window.__autoRunInterval = setInterval(() => {
        if (window.__autoRunCount >= MAX_ACTIONS) {
            console.error("🛑 Safety limit reached.");
            clearInterval(window.__autoRunInterval);
            return;
        }

        const buttons = Array.from(document.querySelectorAll('button'));

        const retryBtn = buttons.find(b =>
            b.innerText.trim() === 'Retry' &&
            b.offsetWidth > 0 &&
            !b.disabled
        );

        // EXACT match only — "RunAlt+⏎" from your DOM dump
        const runBtn = buttons.find(b => {
            const txt = b.innerText.trim();
            return (txt === 'RunAlt+⏎' || txt === 'RunAlt+Enter') &&
                b.offsetWidth > 0 &&
                !b.disabled;
        });

        const activeBtn = retryBtn || runBtn;

        if (activeBtn) {
            const label = activeBtn === retryBtn ? "RETRY" : "RUN";
            window.__autoRunCount++;
            console.warn(`🤖 ${label} clicking in ${CLICK_DELAY/1000}s... (${window.__autoRunCount}/${MAX_ACTIONS})`);
            setTimeout(() => {
                if (activeBtn && activeBtn.offsetWidth > 0) {
                    activeBtn.dispatchEvent(new MouseEvent('click', {
                        bubbles: true, cancelable: true, composed: true
                    }));
                    console.log(`✅ ${label} triggered.`);
                }
            }, CLICK_DELAY);
        }
    }, CHECK_SPEED);

    console.log("🚀 Auto-Run active (exact match only).");
    console.log("💡 To stop: clearInterval(window.__autoRunInterval)");
})();