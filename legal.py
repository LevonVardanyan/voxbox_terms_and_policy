"""Pages a payment provider's review looks for (Dodo Payments, the merchant of record for website purchases):
/pricing/ (what is sold on the website and for how much), /refund-policy/, /acceptable-use/.

WEB_PAY_LIVE is False until website buying is switched on. While False, /pricing/ says buying on the
website is not open yet and is kept out of the menu, the sitemap and search engines, so the site makes
no promise it cannot keep. Turn it on together with the server's DODO_* settings.

PACKS and PLANS repeat the server's price table (multitrack-audio-editor-server/lib/dodo.js, PACKS and
PLANS). OWNER MUST CONFIRM THESE PRICES; change them in both places, and in Dodo's products."""

WEB_PAY_LIVE = False
MAIL = "development@zazavoxbox.com"
UPDATED = "December 6, 2026"

PACKS = [(15, "0.99"), (40, "1.99"), (100, "3.99"), (300, "9.49"), (700, "19.99"), (1500, "39.99")]                                     # credits, US dollars
PLANS = [("Weekly", "5.99", "every week"), ("Monthly", "12.99", "every month"), ("Yearly", "47.99", "every year"), ("Lifetime", "199.99", "one payment")]


def _doc(head, FOOT, title, desc, path, h1, body, index=True):
    pg = head(title, desc, path, path)   # current page: lights its menu link (Pricing)
    if not index: pg = pg.replace('<link rel="canonical"', '<meta name="robots" content="noindex">\n<link rel="canonical"', 1)
    return (pg + f'<div class="page-head"><div class="wrap narrow"><h1 class="page-title">{h1}</h1></div></div>'
            f'<section style="padding-top:6px"><div class="wrap narrow"><div class="doc">{body}</div></div></section>' + FOOT)


def pages(head, FOOT):
    mail = f'<a href="mailto:{MAIL}">{MAIL}</a>'
    packs = "".join(f"<tr><td>{c:,} credits</td><td>${p}</td><td>{float(p) * 100 / c:.1f}¢</td></tr>" for c, p in PACKS)
    plans = "".join(f"<tr><td>{n}</td><td>${p}</td><td>{w}</td></tr>" for n, p, w in PLANS)
    state = ('<p><a class="btn btn-grad" href="/account/#buy">Buy on your account page</a></p>' if WEB_PAY_LIVE else
             '<p><b>Buying on the website is not open yet.</b> Until it opens, credits and Pro are bought in the VoxBox app, at the prices the App Store and Google Play show there.</p>')
    pricing = (
        f'{state}'
        '<h2>What is free</h2><p>The online tools, the audio mixer, the video editor and the drum pad are free to use in your browser. Nothing is charged without a purchase you make yourself.</p>'
        '<h2>Credits</h2><p>Credits pay for the AI tools: removing vocals or noise, text to speech, speech to text, AI music and songs, voice changing, captions. '
        'Each run costs a number of credits that is shown before it starts. If a run fails, its credits come back automatically.</p>'
        f'<table><tr><th>Pack</th><th>Price</th><th>For one credit</th></tr>{packs}</table>'
        '<p>A pack is one payment; it does not renew. The credits are added to your VoxBox account right after the payment and do not expire. '
        'Credits can be spent only inside VoxBox. They are not money: they cannot be cashed out, exchanged, sold or passed to another account.</p>'
        '<h2>VoxBox Pro</h2><p>Pro on the website lets you save from the Pro tools (Equalizer, Reverb and echo, Voice changer) and export videos that use Pro features in the online video editor. '
        'A plan bought on the website works on the website; in the VoxBox app on a phone, Pro is bought in the App Store or Google Play. Pro does not include credits.</p>'
        f'<table><tr><th>Plan</th><th>Price</th><th>Charged</th></tr>{plans}</table>'
        '<p>Weekly, monthly and yearly plans renew automatically at the same price until you cancel. You can cancel at any time from your account page; Pro then stays until the end of the time already paid for. '
        'Lifetime is one payment and does not renew. There is no free trial.</p>'
        '<h2>Payment</h2><p>Prices are in US dollars. Tax (such as VAT) may be added at checkout for your country. '
        'Website payments are taken by Dodo Payments (dodopayments.com), our reseller and the merchant of record: Dodo Payments is the seller on your receipt, collects any sales tax or VAT, and its name appears on your card statement.</p>'
        f'<p>See the <a href="/refund-policy/">Refund policy</a> and the <a href="/terms-of-use/#web-purchases">Terms of use</a>. Questions: {mail}.</p>')
    refund = (
        f'<p class="date">Last updated: {UPDATED}</p>'
        '<p>This policy is for purchases made on the website zazavoxbox.com. Purchases made inside the VoxBox app are refunded by Apple or Google under their own rules.</p>'
        '<h2>Credit packs</h2><ul><li>A pack whose credits have not been used is refunded in full if you ask within 14 days of the payment.</li>'
        '<li>If some of the pack\'s credits were used, we can refund the part that was not used. Credits already spent on finished runs are not refunded.</li>'
        '<li>When an AI run fails, its credits are returned to your balance automatically; no request is needed.</li></ul>'
        '<h2>VoxBox Pro</h2><ul><li>The first payment of a weekly, monthly or yearly plan, and a Lifetime payment, are refunded in full if you ask within 14 days of that payment.</li>'
        '<li>Renewal payments are not refunded for time that has already started. Cancel before the renewal date to stop the next payment: your account page has a Manage subscription button. After you cancel, Pro stays until the end of the paid time.</li></ul>'
        '<h2>Mistakes</h2><p>A payment taken twice, or for something you did not receive, is always refunded.</p>'
        f'<h2>How to ask</h2><p>Write to {mail} from the email address you paid with and include the order number from your receipt. We answer within 3 business days. '
        'A refund goes back to the payment method you used, through Dodo Payments, the merchant of record for website purchases; the bank can take a few days to show it.</p>'
        '<h2>What a refund changes</h2><p>Refunded credits are removed from your balance, and a refunded Pro plan ends at once. A payment dispute (chargeback) opened with the bank is handled the same way, and the account can no longer buy on the website.</p>'
        '<h2>Your rights</h2><p>Nothing here limits the rights the law of your country gives you as a consumer.</p>')
    aup = (
        f'<p class="date">Last updated: {UPDATED}</p>'
        '<p>These rules apply to everything made with VoxBox, on the website and in the app, and above all to the AI tools.</p>'
        '<h2>Not allowed</h2><ul>'
        '<li>Sexual, pornographic, nude or sexually suggestive content (NSFW), of real or invented people.</li>'
        '<li>Any sexual or exploitative content involving minors.</li>'
        '<li>Deepfakes: content that puts a real person\'s face, body or voice into something they did not do or say, without their permission. This includes face swaps, voice cloning of someone else, and "undress" edits.</li>'
        '<li>Extreme violence, gore, or content that praises or supports terrorism.</li>'
        '<li>Harassment, threats, hate against people for who they are, or content meant to deceive people (fraud, false documents, impersonation).</li>'
        '<li>Anything illegal, or that uses someone else\'s music, voice, picture or video without the right to do so.</li>'
        '<li>Attempts to get around these rules or the tools\' safety checks.</li></ul>'
        '<h2>What we do</h2><p>A request can be refused by a tool or by the AI model behind it. We can remove content, refuse a run, and suspend or close an account that breaks these rules; credits spent on refused or removed content are not refunded. '
        'We report illegal content where the law requires it.</p>'
        '<h2>About the AI tools</h2><p>VoxBox is an independent product. Its AI tools are built on models made by other companies; VoxBox is not affiliated with or endorsed by them.</p>'
        f'<h2>Report a problem</h2><p>Write to {mail}.</p>')
    return {
        "pricing/index.html": _doc(head, FOOT, "Pricing on the web — VoxBox", "Credit packs and VoxBox Pro on the website: prices, what credits are, how plans renew.", "/pricing/", "Pricing on the website", pricing, index=WEB_PAY_LIVE),
        "refund-policy/index.html": _doc(head, FOOT, "Refund policy — VoxBox", "Refunds for credit packs and VoxBox Pro bought on the website.", "/refund-policy/", "Refund policy", refund),
        "acceptable-use/index.html": _doc(head, FOOT, "Acceptable use — VoxBox", "What may not be made with VoxBox and its AI tools.", "/acceptable-use/", "Acceptable use policy", aup),
    }
