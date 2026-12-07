"""/account/ — sign in with Google or email (Firebase Authentication, account.js); the signed-in
account's credits and Pro, and, while the server's catalog says buying is open (pay.js), the shop."""

GOOGLE = ('<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/>'
          '<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>'
          '<path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/>'
          '<path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"/></svg>')

# The payment-return banner lives in the signed-in part (not the shop), so it shows even when the catalog
# cannot be loaded.
PAID = ('<div class="paid" data-paid hidden role="status"><span class="spin sm" data-paid-spin></span><span class="ms ok" data-paid-ok hidden aria-hidden="true">check_circle</span>'
        '<div><b data-paid-title></b><p data-paid-text></p></div></div>')

# The shop: filled by account.js from GET /api/web-pay/catalog. It stays hidden (and the "bought in the app"
# line above shows) while the server answers payments_off, and while nobody is signed in.
SHOP = ('<div id="buy" class="shop" hidden>'
        '<h2 class="shop-h">Buy credits</h2>'
        '<p class="small">Credits pay for the AI tools. The price of a run shows before it starts, and a failed run gives its credits back. '
        'Credits can be used only inside VoxBox: they are not money and cannot be cashed out or passed to someone else.</p>'
        '<div class="pks" data-packs></div>'
        '<div data-pro-shop><h2 class="shop-h">Get Pro</h2>'
        '<p class="small">Pro on the website: save from the Pro tools (Equalizer, Reverb and echo, Voice changer) and export videos that use Pro features in the online editor. '
        'A plan bought here works on this website; in the VoxBox app on a phone, Pro is bought in the App Store or Google Play.</p>'
        '<div class="pks" data-plans></div>'
        '<p class="small">Weekly, monthly and yearly plans renew automatically at the same price until you cancel. You can cancel at any time with Manage subscription; Pro then stays until the end of the time you paid for.</p></div>'
        '<p class="small a-has" data-has-pro hidden></p>'
        '<button class="btn btn-white" data-manage hidden>Manage subscription</button>'
        '<p class="note" data-shop-note role="alert"></p>'
        '<div data-history-wrap hidden><h2 class="shop-h">Your purchases</h2><div class="rows" data-history></div></div>'
        '<p class="small shop-legal">Prices are in US dollars; tax may be added at checkout for your country. Payment is taken by Dodo Payments, our reseller and the merchant of record for these purchases. '
        '<a href="/pricing/">Pricing</a> · <a href="/terms-of-use/#web-purchases">Terms</a> · <a href="/refund-policy/">Refund policy</a> · <a href="/support/">Support</a></p>'
        '</div>')

def pages(head, FOOT, ver):
    pg = head("Your VoxBox account", "Sign in to VoxBox on the web with Google or your email.", "/account/", "/account/")
    pg += ('<div class="page-head"><div class="wrap narrow"><h1 class="page-title">Your account</h1></div></div>'
           '<section style="padding-top:6px"><div class="wrap narrow"><div id="acct" class="acct" data-state="loading" data-mode="in">'
           '<div class="a-loading"><span class="spin"></span></div>'
           '<div class="a-out"><h2 data-title>Sign in</h2>'
           f'<button class="btn btn-white wide" data-google>{GOOGLE}Continue with Google</button>'
           '<div class="or"><span>or</span></div>'
           '<form novalidate><label>Email<input type="email" name="email" autocomplete="email" inputmode="email" required></label>'
           '<label class="pwrow">Password<input type="password" name="password" autocomplete="current-password" minlength="6"></label>'
           '<button class="btn btn-grad wide" type="submit" data-submit>Sign in</button></form>'
           '<p class="note" data-note role="status"></p>'
           '<div class="a-links"><button class="lnk m-in" data-mode-to="up">Create an account</button><button class="lnk m-in" data-mode-to="reset">Forgot password?</button>'
           '<button class="lnk m-other" data-mode-to="in">Back to sign in</button></div></div>'
           '<div class="a-in"><div class="who"><span class="ava" data-ava></span><span class="t"><b data-uname></b><span data-uemail></span></span></div>'
           '<div class="verify" hidden><p>Confirm your email: we sent you a link.</p><button class="chip" data-resend>Send again</button></div>'
           '<p class="note" data-note role="status"></p>'
           + PAID +
           '<div class="a-stats"><div class="a-stat"><span>Credits</span><b><img src="/icons/credit.svg" alt=""><span data-credits>…</span></b></div>'
           '<div class="a-stat"><span>VoxBox Pro</span><b><img src="/icons/star.svg" alt=""><span data-pro>…</span></b></div></div>'
           '<p class="small a-off" data-app-only hidden>Credits and Pro are bought in the VoxBox app: sign in there with the same account.</p>'
           '<a class="btn btn-grad wide a-buy" data-to-buy hidden href="#buy">Buy credits or get Pro</a>'
           '<div class="rows" style="margin-top:14px"><a class="row" href="/online/"><span class="sq"><i class="ms" aria-hidden="true">tune</i></span><span class="t"><b>Free online tools</b><span>Mixer, drum pad, audio and video tools</span></span></a></div>'
           '<div class="a-actions"><button class="btn btn-white" data-out>Sign out</button><button class="lnk danger" data-del>Delete account</button></div>'
           '<div class="del-ask" hidden><p>Delete your account for good? This cannot be undone.</p><div class="lab-actions"><button class="btn btn-white" data-del-no>Keep it</button><button class="btn danger-btn" data-del-yes>Delete</button></div></div>'
           '</div></div>'
           + SHOP +
           '<p class="small" style="margin-top:14px">By signing in you agree to the <a href="/terms-of-use/">Terms of Use</a> and the <a href="/privacy-policy/">Privacy Policy</a>.</p>'
           f'</div></section><script src="{ver("pay.js")}" defer></script><script src="{ver("account.js")}" defer></script>')
    return {"account/index.html": pg + FOOT}
