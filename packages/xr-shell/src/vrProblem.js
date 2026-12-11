// When the headset's browser won't start VR, the page says so and what to do about it. Otherwise
// Enter VR just looks dead. A Quest's browser refuses once if another tab is still in VR, and gets stuck
// refusing every site if VR was asked for while the headset's "Finding position in room" was up (and it
// then slept): closing its window doesn't clear that, as its process lives on. Seen 2026-12-11.

const HEADSET = /OculusBrowser|Quest|Pico|Wolvic|Android XR|\bVR\b/i;

/** What to tell the viewer about `error`, thrown on entering VR: { title, body }. */
export function vrProblem(error, { headset = false } = {}) {
  const name = error?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return { title: 'VR was not allowed', body: 'Press Enter VR again. If the browser asks, choose Allow.' };
  }
  if (headset && (name === 'NotSupportedError' || name === 'InvalidStateError')) {
    return {
      title: 'Your headset’s browser would not start VR',
      body: 'Press Enter VR again. If it still does not start, the browser is stuck: restart the headset, then come back here.',
    };
  }
  return {
    title: 'VR did not start',
    body: headset
      ? 'Press Enter VR again. If it still does not start, restart the headset.'
      : 'Check that your headset is on and connected, then press Enter VR again.',
  };
}

let box = null;

export function hideVrProblem() {
  box?.remove();
  box = null;
}

/** Shows it over the page until it's closed or VR starts. */
export function showVrProblem(error) {
  hideVrProblem();
  window.gtag?.('event', 'vr_refused', { reason: error?.name || 'unknown' });
  const { title, body } = vrProblem(error, { headset: HEADSET.test(navigator.userAgent || '') });
  const make = (tag, text, css) => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    return el;
  };
  box = make('div', '', 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483000;box-sizing:border-box;width:min(480px,calc(100vw - 32px));padding:24px 26px;border-radius:20px;background:#0c0d12;color:#fff;border:2px solid #ffb020;box-shadow:0 18px 60px rgba(0,0,0,.6);font:400 19px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:left');
  box.className = 'vrtor-vr-problem';
  box.setAttribute('role', 'alert');
  const close = make('button', 'OK', 'font:700 18px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;min-height:48px;padding:0 32px;border:0;border-radius:999px;background:#ffb020;color:#111;cursor:pointer');
  close.type = 'button';
  close.addEventListener('click', hideVrProblem);
  box.append(
    make('strong', title, 'display:block;font-size:23px;line-height:1.25;margin:0 0 8px'),
    make('p', body, 'margin:0 0 18px;color:#d5d9e2'),
    close,
  );
  document.body.append(box);
}
