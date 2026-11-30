/* Shared public GHS-to-USD display formatting. */
window.WCMPrice = (() => {
    const rateReady = WCM.get('/exchange-rates/ghs-usd').then(response => {
        if (!response || typeof response !== 'object') return null;
        const rate = Number(response.rate);
        if (!Number.isFinite(rate) || rate <= 0) return null;

        const effectiveDate = response.asOf;
        const fetchedAt = response.fetchedAt || response.fetched_at;
        const dateValue = effectiveDate || fetchedAt;
        let dateLabel = '';
        if (dateValue) {
            const date = new Date(dateValue);
            if (!Number.isNaN(date.getTime())) {
                const formattedDate = date.toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    timeZone: 'UTC',
                });
                dateLabel = effectiveDate
                    ? `Rate effective: ${formattedDate}`
                    : `Rate fetched: ${formattedDate}`;
            }
        }
        if (!dateLabel && (response.stale === true || response.isStale === true)) {
            dateLabel = 'Using a stale exchange rate';
        }
        return { rate, dateLabel };
    }).catch(error => {
        console.warn('Exchange rate unavailable; displaying GHS prices only.', error);
        return null;
    });

    function formatUsdEquivalent(amount, priceLabel, rate) {
        const ghsAmount = Number(amount);
        if (amount == null || amount === '' || !Number.isFinite(ghsAmount) || ghsAmount < 0 ||
            /price\s+on\s+request/i.test(String(priceLabel || ''))) return null;
        const suffix = String(priceLabel || '').match(/(?:GHS|GH₵)\s*[\d,.]+(.*)$/i)?.[1]?.trim();
        const usdAmount = Math.round(ghsAmount * rate);
        return `≈ $${usdAmount.toLocaleString('en-US')}${suffix ? ` ${suffix}` : ''}`;
    }

    function displayGhsLabel(priceLabel) {
        return String(priceLabel ?? '').replace(/\bGHS\b/gi, 'GH₵');
    }

    function attach(target, amount, priceLabel) {
        rateReady.then(exchangeRate => {
            if (!exchangeRate) return;
            const equivalent = formatUsdEquivalent(amount, priceLabel, exchangeRate.rate);
            if (!equivalent) return;

            const value = document.createElement('span');
            value.className = 'price-usd-amount';
            value.textContent = equivalent;
            target.replaceChildren(value);
            if (exchangeRate.dateLabel) {
                const date = document.createElement('span');
                date.className = 'price-rate-date';
                date.textContent = exchangeRate.dateLabel;
                target.append(date);
            }
            target.hidden = false;
        });
    }

    return { attach, displayGhsLabel, formatUsdEquivalent };
})();
