"""/account/ — sign in with Google or email (Firebase Authentication, account.js)."""

GOOGLE = ('<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/>'
          '<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>'
          '<path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/>'
          '<path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"/></svg>')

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
           '<div class="rows" style="margin-top:14px"><a class="row" href="/online/"><span class="sq"><i class="ms">tune</i></span><span class="t"><b>Free online tools</b><span>Mixer, drum pad, audio and video tools</span></span></a></div>'
           '<div class="a-actions"><button class="btn btn-white" data-out>Sign out</button><button class="lnk danger" data-del>Delete account</button></div>'
           '<div class="del-ask" hidden><p>Delete your account for good? This cannot be undone.</p><div class="lab-actions"><button class="btn btn-white" data-del-no>Keep it</button><button class="btn danger-btn" data-del-yes>Delete</button></div></div>'
           '</div></div>'
           '<p class="small" style="margin-top:14px">By signing in you agree to the <a href="/terms-of-use/">Terms of Use</a> and the <a href="/privacy-policy/">Privacy Policy</a>.</p>'
           f'</div></section><script src="{ver("account.js")}" defer></script>')
    return {"account/index.html": pg + FOOT}
