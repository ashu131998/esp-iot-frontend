/**
 * The page a camera's live view plays in (components/alerts/alert-camera.tsx): the stream is an MJPEG, which only a web
 * view plays (a plain <img>, as every browser does), so a small web view shows this page, and says when frames come.
 * Pure: __tests__/alerts-live-page.test.ts.
 */
export function streamPage(src: string): string {
  const safe = src.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}img{display:block;width:100%;height:100%;object-fit:contain}</style>'
    + `</head><body><img src="${safe}" onload="window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('frame')"></body></html>`;
}
