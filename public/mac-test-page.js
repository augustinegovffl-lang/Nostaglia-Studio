// The test of this Mac: one press, one to two hours in which nobody has to do anything, and one report to send to Claude. What it tries out is in
// src/mactest/stations.js. Here stands only what will happen, how far it is and what came out.
import { el } from './dom.js';
import { badge, button, copier, hint, long, many, part, when } from './pilot-parts.js';

// How each outcome is called, so that nobody has to know what a colour means.
const SAYS = { ok: ['Works', ''], part: ['Works in part', 'open'], bad: ['Does not work', 'wrong'], left: ['Not tried', 'open'], working: ['At it now', 'open'] };
const about = (minutes) => long(minutes * 60);
const toGo = (left) => (left > 1 ? `${about(left).replace(/^a/, 'A')} left. ` : '');
const works = ({ ok, of }) => `${ok === of ? `All ${of}` : `${ok} of ${of}`} work on this Mac`;

// The card under "Now", as long as something about the test is open: nobody has pressed the button yet, it runs, or its report was not saved. bright: whether
// it is the next thing to do. film: somebody works on their film, and then a test that nobody has begun is only offered.
export function testCard(open) {
  const card = part({ class: 'need' }, (test, bright, film) => {
    if (!test || (test.state === 'done' && test.saved)) return null;
    const look = (text) => el('div', { class: 'row' }, [button(text, open, bright ? { class: 'primary big' } : {})]);
    if (test.state === 'running') return [el('h3', { textContent: 'This Mac is being tested' }), el('p', { textContent: test.name ? `${test.name}: ${test.step}. ${toGo(test.left)}` : 'It begins as soon as the video that is being made now is finished.' }), look('See how far it is')];
    if (test.state === 'stopped') return [el('h3', { textContent: 'The test of this Mac was stopped' }), el('p', { textContent: 'It can go on where it was.' }), look('Go on with it')];
    if (test.state === 'done') return [el('h3', { textContent: `The test is finished. ${works(test.counted)}` }), el('p', { textContent: 'Send its report to Claude, so that what doesn\'t work here can be repaired.' }), look('See the report')];
    return [
      el('h3', { textContent: film ? 'This Mac can show what works on it' : 'First let this Mac show what works on it' }),
      el('p', { textContent: `One press, and the app makes a short video all by itself, goes on after a crash that is made on purpose, repairs a broken scene and tries out everything else. That takes ${about(test.left)}, costs nothing, and your own videos are not touched. Afterwards there is one file to send to Claude.` }),
      look('Test this Mac'),
    ];
  });
  return { node: card.node, show(test, bright, film) { card.show(test, bright, film); card.node.className = film && !test?.state ? 'offered' : 'need'; } };
}

// lab(): opens the AI Lab, where the first experiment waits.
export function macTest({ api, lab }) {
  let data = null;
  const open = new Set(); // the stations that somebody has unfolded
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  const say = (err) => { failed.textContent = err.message; failed.hidden = false; };
  const tell = (what) => async () => { failed.hidden = true; try { data = await api('/api/autopilot/test', { method: 'POST', body: { what } }); draw(); } catch (err) { say(err); } };
  // As a link, so that every browser keeps it as a file.
  const save = (text, more = {}) => el('a', { class: 'button', href: '/files/mac-test/report', download: '', textContent: text, ...more });
  const forClaude = copier(async () => (await api('/api/autopilot/test/text')).text, 'Copy it as text');

  const top = part({ class: 'mac-test' }, ({ state, waits, left, minutes, counted, began, film, stations, plugged }) => {
    const now = stations.find((s) => s.state === 'working' && s.step);
    const over = stations.filter((s) => ['ok', 'part', 'bad', 'left'].includes(s.state)).length;
    const battery = plugged === false ? el('p', { class: 'warn', textContent: 'This Mac runs on its battery. Plug it in first, or everything takes longer and may not reach its end.' }) : null;
    if (!state) return [
      el('h3', { textContent: 'Test this Mac' }),
      el('p', { textContent: 'One press, and the app tries out here what it can really do. It makes a short video and a first-person film of seven scenes all by itself, is closed in the middle of its work like in a crash, is ended by the emergency stop, and breaks a scene on purpose to repair it. Then it writes one report.' }),
      el('ul', { class: 'plain-list' }, [`It takes ${about(minutes)}. Nobody has to do anything, so the night is a good time.`, 'It costs nothing, and nothing leaves this Mac.', 'Your own videos are not touched. The test has a folder of its own.', 'Leave the Mac plugged in and open. The screen may go dark.'].map((textContent) => el('li', { textContent }))),
      battery, el('div', { class: 'row' }, [button('Start the test', tell('start'), { class: 'primary big', disabled: plugged === false })]),
    ];
    if (state === 'running') return [
      el('h3', { textContent: waits ? 'The test waits for its turn' : 'This Mac is being tested' }),
      el('p', { role: 'status', textContent: waits ? 'It begins as soon as the video that is being made now is finished.' : now ? `${now.name}: ${now.step}` : 'One moment...' }),
      el('progress', { max: minutes, value: Math.max(0, minutes - left), 'aria-label': 'The whole test' }),
      hint(`${toGo(left)}You can close this window, or do something else on the Mac. Only leave the app and the Mac open.`),
      el('div', { class: 'row' }, [button('Stop the test', tell('stop'), { class: 'quiet' })]),
    ];
    if (state === 'stopped') return [
      el('h3', { textContent: 'The test was stopped' }), el('p', { textContent: `${over} of ${stations.length} parts are done, and they stay. It goes on with the next one.` }), battery,
      el('div', { class: 'row' }, [button('Go on with the test', tell('start'), { class: 'primary big', disabled: plugged === false }), over ? save('Save the report so far') : null, button('Start from the beginning', tell('again'), { class: 'quiet' })].filter(Boolean)),
    ];
    return [
      el('div', { class: film ? 'ask-film' : '' }, [
        film ? el('video', { controls: true, playsInline: true, preload: 'metadata', src: `${film}#t=0.4`, title: 'The video that the test has made' }) : null,
        el('div', {}, [
          el('h3', { class: 'said', textContent: works(counted) }),
          hint(`Tested ${when(began)}.${counted.tried < counted.of ? ` ${many(counted.of - counted.tried, 'thing')} could not be tried.` : ''}${film ? ` ${/\/film\.mp4$/.test(film) ? 'The app made the film beside this by itself, scene by scene, with plain figures of our own' : 'The video beside this was made without anybody\'s help'}. It is a test, not the final look.` : ''}`),
          el('div', { class: 'row' }, [save('Save the report for Claude', { class: 'button primary big' })]),
          hint('It goes to your Downloads folder. Drag that file into the chat with Claude. In it are times, numbers and the pictures of this test, but no key, no name and none of your own videos.'),
          el('div', { class: 'row' }, [button('Then make the first experiment', () => lab())]),
          forClaude, button('Test again', () => { if (confirm('Test this Mac again from the beginning? What the last test made is thrown away. Your own videos are not touched.')) tell('again')(); }, { class: 'text' }),
        ]),
      ].filter(Boolean)),
    ];
  });
  const mark = (ok) => (ok === null ? '\u2013' : ok ? '\u2713' : '\u2717');
  // top: the film that stands at the top of the page already.
  const list = part({ class: 'stations' }, (stations, state, top) => [
    el('h3', { textContent: state ? 'What was tried' : 'What it tries' }),
    el('ul', { class: 'bare' }, stations.map((s) => {
      const said = SAYS[s.state];
      const head = [el('strong', { textContent: s.name }), said ? badge(...said) : null, el('small', { textContent: s.says ?? s.about })].filter(Boolean);
      if (!s.notes.length && !s.error) return el('li', {}, head);
      return el('li', {}, [el('details', { open: open.has(s.id), ontoggle: (e) => { if (e.target.open) open.add(s.id); else open.delete(s.id); } }, [
        el('summary', {}, head),
        el('ul', { class: 'bare' }, s.notes.map((n) => el('li', { class: n.ok === null ? 'left' : n.ok ? 'ok' : 'bad' }, [el('b', { textContent: mark(n.ok) }), el('div', {}, [n.name, el('small', { textContent: n.says })])]))),
        s.error ? el('p', { class: 'warn', textContent: `It broke off: ${s.error}` }) : null,
        s.film && s.film.url !== top ? el('figure', { class: 'test-film' }, [el('video', { controls: true, playsInline: true, preload: 'metadata', src: `${s.film.url}#t=0.4`, title: s.film.says }), el('figcaption', { textContent: `${s.film.says}. It is a test, not the final look.` })]) : null,
      ].filter(Boolean))]);
    })),
  ]);
  // What is proven, and by what. The last column is this Mac, and it is empty until the test was here.
  const yes = (says, partly) => (!says ? [el('small', { textContent: 'Not yet' })] : [partly ? badge(...SAYS.part) : el('b', { textContent: mark(true) }), el('span', { textContent: says })]);
  const proof = part({ class: 'proof' }, ({ on, rows }) => [
    el('h3', { textContent: 'What is proven, and by what' }),
    hint(`That something is built proves nothing yet. The tests run before every new version. The next two columns were counted on ${on}, on another computer. Only the last one is about this Mac, and the test above fills it in.`),
    el('div', { class: 'wide' }, [el('table', {}, [
      el('thead', {}, [el('tr', {}, ['', 'Built', 'Automated tests', 'Whole runs with stand-ins for the AI', 'With the real AI, on another computer', 'On this Mac'].map((textContent) => el('th', { textContent, scope: 'col' })))]),
      el('tbody', {}, rows.map((r) => el('tr', {}, [
        el('th', { scope: 'row', textContent: r.name }), el('td', {}, r.built ? [el('b', { textContent: mark(true) })] : yes(null)), el('td', {}, yes(r.tests ? many(r.tests, 'test') : null)), el('td', {}, yes(r.pretend, r.partly === 'pretend')), el('td', {}, yes(r.real, r.partly === 'real')),
        el('td', {}, r.here ? [badge(...SAYS[r.here.state]), el('small', { textContent: r.here.says })] : [el('small', { textContent: r.can ? 'Press "Test this Mac"' : 'Not yet' })]),
      ]))),
    ])]),
  ]);
  let plugged = null;
  function draw() {
    if (!data) return;
    top.show({ ...data, plugged, stations: data.stations.map(({ id, name, state, step }) => ({ id, name, state, step })) });
    list.show(data.stations.map(({ step, ...s }) => s), data.state, data.state === 'done' ? data.film : null);
    proof.show(data.proof);
  }
  return {
    node: el('div', { class: 'pilot-test' }, [failed, top.node, list.node, proof.node]),
    // Asks how far it is. mac: what is known about the power right now.
    async look(mac) { plugged = mac?.plugged ?? null; try { data = await api('/api/autopilot/test'); draw(); } catch (err) { say(err); } },
  };
}
