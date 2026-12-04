/**
 * Draw screens: full-screen toggle on every stage (operator + live) and the winner-reveal
 * cheer (/cheer.mp3) played once per batch, respecting mute, silent if autoplay is blocked.
 *
 * Run: npx tsx tests/draw_screen_fullscreen_and_cheer.test.ts
 */
import fs from 'fs';
import path from 'path';

let passed = 0;
let failed = 0;
function assert(cond: boolean, msg: string) {
  if (cond) { console.log(`  ✅ [PASS] ${msg}`); passed++; } else { console.error(`  ❌ [FAIL] ${msg}`); failed++; }
}
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const op = read('src/pages/admin/HierarchicalDrawWorkflow.tsx');
const live = read('src/pages/LiveScreen.tsx');

console.log('--- full screen (operator) ---');
const header = op.slice(op.indexOf('<header'), op.indexOf('</header>'));
const stagesStart = op.indexOf("stage === 'WINNERS_SCREEN' && activeBatch?.isCompleted");
assert(header.includes('id="draw-fullscreen-toggle"') && header.includes('onClick={toggleFullscreen}'), 'toggle lives in the shared header');
assert(op.indexOf('</header>') < stagesStart, 'header is rendered above every stage (location selection, wheel, winners)');
assert(header.includes("title={isFullscreen ? 'Exit full screen' : 'Full screen'}"), 'tooltip "Full screen"');
assert(header.includes('{isFullscreen ? <Minimize2') && header.includes('<Maximize2'), 'icon switches Maximize2 / Minimize2');
assert(op.includes('document.documentElement.requestFullscreen'), 'whole page (document.documentElement)');
assert(/addEventListener\('fullscreenchange', onFullscreenChange\)/.test(op) && op.includes('setIsFullscreen(!!document.fullscreenElement)'),
  'icon follows fullscreenchange (Esc updates it)');
assert(!/requestFullscreen\?\.\(\)\.catch\(\(\) => \{ \}\);\s*setIsFullscreen\(true\)/.test(op), 'state is not set optimistically');

console.log('--- full screen (live) ---');
assert(live.includes('document.documentElement.requestFullscreen') && live.includes("addEventListener('fullscreenchange'"), 'live screen uses the Fullscreen API + fullscreenchange');
assert(live.includes("title={isFullscreen ? 'Exit full screen (F)' : 'Full screen (F)'}"), 'live tooltip "Full screen"');

console.log('--- winner-reveal cheer ---');
assert(fs.existsSync(path.join(process.cwd(), 'public', 'cheer.mp3')), 'public/cheer.mp3 exists (served at /cheer.mp3)');
assert(op.includes("new Audio('/cheer.mp3')") && op.includes("audio.preload = 'auto'") && !op.includes('/sounds/win.mp3'), 'operator preloads /cheer.mp3');
assert(/playWinnerCheer\(activeBatch\.batchId\);\s*\n\s*setStage\('WINNERS_SCREEN'\)/.test(op), 'operator plays it when the winners grid appears');
assert(op.includes('cheeredBatchIdsRef.current.has(key)') && live.includes('cheeredBatchIdsRef.current.has(key)'), 'once per batch on both screens');
assert(/const playSound = useCallback\(\s*\(type: 'tick' \| 'win'\) => \{\s*if \(isMuted\) return;/.test(op), 'operator respects mute');
const liveCheer = live.slice(live.indexOf('const playWinnerCheer'), live.indexOf('}, [isMuted]);', live.indexOf('const playWinnerCheer')));
assert(liveCheer.includes('isMuted') && liveCheer.includes('.catch(() => {})') && !liveCheer.includes('setAudioBlocked'),
  'live: respects mute, fails silently (no popup) when autoplay is blocked');
assert(live.includes('<audio ref={winAudioRef} src="/cheer.mp3" preload="auto" />'), 'live preloads /cheer.mp3');
assert(!live.includes('playAudio(winAudioRef.current)'), 'every live reveal path goes through the once-per-batch cheer');
assert((live.match(/playWinnerCheer\(data\.batchId\)/g) || []).length === 2, 'BATCH_DRAW_COMPLETED + BATCH_WINNER_REVEALED (same batch) share one cheer');

console.log('--- no "DRAWING ALL PRIZES..." button while the wheel spins ---');
assert(!op.includes('DRAWING ALL PRIZES') && !live.includes('DRAWING ALL PRIZES'), 'label removed from operator and live screens');
assert(op.includes('const isWheelSpinPhase = (isSpinning || actionLoading) && !isFinalizingDraw;'), 'spin phase = spin request in flight or wheel turning');
const drawBtn = op.slice(op.indexOf('id="wheel-draw-button"'), op.indexOf('</button>', op.indexOf('id="wheel-draw-button"')));
assert(drawBtn.includes("${isWheelSpinPhase ? ' invisible pointer-events-none' : ''}"), 'button hidden (visibility) during the spin, space kept so the wheel does not jump');
assert(drawBtn.includes('disabled={isSpinning || actionLoading || isFinalizingDraw}') && drawBtn.includes('tabIndex={isWheelSpinPhase ? -1 : undefined}'), 'still disabled and not focusable during the spin');
assert(drawBtn.includes('<span>DRAW</span>'), 'DRAW button before the spin unchanged');
const clickGuard = op.slice(op.indexOf('const handleClickDraw'), op.indexOf('drawExecutionLockRef.current = true;'));
assert(clickGuard.includes('isSpinning ||') && clickGuard.includes('drawExecutionLockRef.current'), 'handleClickDraw guard against a second draw stays');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
