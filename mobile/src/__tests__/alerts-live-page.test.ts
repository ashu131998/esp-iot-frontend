import { streamPage } from '../lib/live-page';

describe('the live view page', () => {
  it('plays the stream in a plain image and says when frames come', () => {
    const page = streamPage('https://api.floorbeat.in/v1/live/cam-1/stream?token=abc&x=1');
    expect(page).toContain('<img src="https://api.floorbeat.in/v1/live/cam-1/stream?token=abc&amp;x=1"');
    expect(page).toContain("postMessage('frame')");
  });

  it('never lets the link break out of its attribute', () => {
    const page = streamPage('https://x/"><script>alert(1)</script>');
    expect(page).not.toContain('<script>');
    expect(page).toContain('&quot;&gt;&lt;script&gt;');
  });
});
