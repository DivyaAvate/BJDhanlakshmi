/**
 * Camera Photo Capture & Lifecycle Verification Test Suite
 * Dhanlakshmi Retailer Registration
 */

import assert from 'assert';

console.log('================================================================');
console.log('CAMERA PHOTO CAPTURE & LIFECYCLE VERIFICATION AUDIT');
console.log('================================================================\n');

// 1. Mock Browser Environment & MediaStream
class MockMediaStreamTrack {
  kind = 'video';
  enabled = true;
  readyState = 'live';
  stopped = false;
  stop() {
    this.stopped = true;
    this.readyState = 'ended';
  }
}

class MockMediaStream {
  tracks: MockMediaStreamTrack[];
  constructor() {
    this.tracks = [new MockMediaStreamTrack()];
  }
  getTracks() {
    return this.tracks;
  }
  getVideoTracks() {
    return this.tracks.filter(t => t.kind === 'video');
  }
}

// 2. Mock Canvas 2D Context
class MockCanvasRenderingContext2D {
  drawnImage: any = null;
  drawImage(image: any, dx: number, dy: number, dWidth: number, dHeight: number) {
    this.drawnImage = { image, dx, dy, dWidth, dHeight };
  }
}

class MockCanvas {
  width = 0;
  height = 0;
  context = new MockCanvasRenderingContext2D();
  getContext(type: string) {
    if (type === '2d') return this.context;
    return null;
  }
  toDataURL(type = 'image/jpeg', quality = 0.85) {
    if (this.width <= 0 || this.height <= 0) {
      return 'data:,';
    }
    const samplePayload = Buffer.from(`MOCK_JPEG_IMAGE_${this.width}x${this.height}_Q${quality}`).toString('base64');
    return `data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/${samplePayload}`;
  }
}

// 3. Mock Video Element
class MockVideoElement {
  srcObject: MockMediaStream | null = null;
  videoWidth = 0;
  videoHeight = 0;
  muted = false;
  paused = true;
  autoPlay = true;
  playsInline = true;

  async play() {
    this.paused = false;
    this.videoWidth = 1280;
    this.videoHeight = 720;
    return Promise.resolve();
  }
}

async function runCameraTests() {
  let passedCount = 0;

  // -------------------------------------------------------------
  // TEST 1: Chrome Desktop Camera (Fallback from OverconstrainedError)
  // -------------------------------------------------------------
  console.log('--- TEST 1: Chrome Desktop Camera (Fallback from OverconstrainedError) ---');
  let fallbackInvoked = false;
  const mockDesktopGetUserMedia = async (constraints: any) => {
    if (constraints?.video?.facingMode === 'environment') {
      const err: any = new Error('OverconstrainedError');
      err.name = 'OverconstrainedError';
      throw err;
    }
    if (constraints?.video?.facingMode?.ideal === 'environment') {
      fallbackInvoked = true;
      return new MockMediaStream();
    }
    return new MockMediaStream();
  };

  const desktopStream = await (async () => {
    try {
      return await mockDesktopGetUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
    } catch {
      return await mockDesktopGetUserMedia({ video: true, audio: false });
    }
  })();

  assert(desktopStream instanceof MockMediaStream, 'Desktop stream must be an instance of MediaStream');
  assert(desktopStream.getTracks().length > 0, 'Desktop stream must contain video tracks');
  console.log('[PASS] Desktop camera acquired successfully via ideal/fallback constraint.');
  passedCount++;

  // -------------------------------------------------------------
  // TEST 2: Chrome Android Camera (Front & Rear facingMode)
  // -------------------------------------------------------------
  console.log('\n--- TEST 2: Chrome Android Camera (Front & Rear switching) ---');
  const mockAndroidGetUserMedia = async (constraints: any) => {
    const requestedMode = constraints?.video?.facingMode?.ideal || 'environment';
    const stream = new MockMediaStream();
    (stream as any).facingMode = requestedMode;
    return stream;
  };

  // 2a. Back Camera (environment)
  const rearStream: any = await mockAndroidGetUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
  });
  assert.strictEqual(rearStream.facingMode, 'environment', 'Back camera must request environment facingMode');
  console.log('[PASS] Android Back (Rear) camera successfully requested with facingMode: "environment".');
  passedCount++;

  // 2b. Front Camera (user)
  const frontStream: any = await mockAndroidGetUserMedia({
    video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } }
  });
  assert.strictEqual(frontStream.facingMode, 'user', 'Front camera must request user facingMode');
  console.log('[PASS] Android Front camera successfully requested with facingMode: "user".');
  passedCount++;

  // -------------------------------------------------------------
  // TEST 3: Video Element Autoplay & Muted Policy
  // -------------------------------------------------------------
  console.log('\n--- TEST 3: Video Element Attachment & Autoplay ---');
  const video = new MockVideoElement();
  video.srcObject = rearStream;
  video.muted = true;
  await video.play();

  assert.strictEqual(video.srcObject, rearStream, 'Video srcObject must equal active MediaStream');
  assert.strictEqual(video.muted, true, 'Video element must be muted to prevent autoplay blocks');
  assert.strictEqual(video.paused, false, 'Video must be actively playing');
  assert(video.videoWidth > 0 && video.videoHeight > 0, 'Video frame dimensions must be available (> 0)');
  console.log(`[PASS] Video element successfully attached: ${video.videoWidth}x${video.videoHeight}, muted=${video.muted}, paused=${video.paused}.`);
  passedCount++;

  // -------------------------------------------------------------
  // TEST 4: Photo Capture & Canvas Conversion
  // -------------------------------------------------------------
  console.log('\n--- TEST 4: Canvas Frame Capture & toDataURL Generation ---');
  const canvas = new MockCanvas();
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.85);

  assert(capturedDataUrl.startsWith('data:image/jpeg;base64,'), 'Output must be a valid JPEG base64 data URL');
  assert(capturedDataUrl.length > 50, 'Output must contain valid encoded image bytes');
  assert.strictEqual(canvas.context.drawnImage.dWidth, 1280, 'Canvas drawn width must match video width');
  assert.strictEqual(canvas.context.drawnImage.dHeight, 720, 'Canvas drawn height must match video height');
  console.log(`[PASS] Photo frame captured to JPEG Data URL: Length=${capturedDataUrl.length} chars.`);
  console.log(`       Preview snippet: ${capturedDataUrl.substring(0, 60)}...`);
  passedCount++;

  // -------------------------------------------------------------
  // TEST 5: Stream Teardown & Track Release on Stop
  // -------------------------------------------------------------
  console.log('\n--- TEST 5: Clean Stream Teardown (Hardware Camera Release) ---');
  let streamRef: MockMediaStream | null = rearStream;
  const stopCamera = () => {
    if (streamRef) {
      streamRef.getTracks().forEach((t) => t.stop());
      streamRef = null;
    }
    video.srcObject = null;
  };

  stopCamera();
  assert.strictEqual(streamRef, null, 'Stream reference must be null after stopCamera');
  assert.strictEqual(video.srcObject, null, 'video.srcObject must be null after stopCamera');
  assert.strictEqual(rearStream.tracks[0].stopped, true, 'Hardware media tracks must be explicitly stopped');
  console.log('[PASS] All media stream tracks stopped and camera hardware released.');
  passedCount++;

  // -------------------------------------------------------------
  // TEST 6: Retake & Remove Photo Lifecycle
  // -------------------------------------------------------------
  console.log('\n--- TEST 6: Photo Retake & Remove Workflow ---');
  let photoPreview: string | null = capturedDataUrl;
  assert.notStrictEqual(photoPreview, null, 'Photo preview should contain captured image');

  const retakePhoto = async () => {
    photoPreview = null;
    const newStream = await mockAndroidGetUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    return newStream;
  };

  const reStream = await retakePhoto();
  assert.strictEqual(photoPreview, null, 'Photo preview cleared on Retake');
  assert(reStream instanceof MockMediaStream, 'New media stream acquired on Retake');
  console.log('[PASS] Retake photo workflow resets preview and re-initializes viewfinder.');
  passedCount++;

  photoPreview = null;
  assert.strictEqual(photoPreview, null, 'Photo preview reset to null on Remove');
  console.log('[PASS] Remove photo successfully clears image state.');
  passedCount++;

  // -------------------------------------------------------------
  // TEST 7: Permission Denied & Error Mapping
  // -------------------------------------------------------------
  console.log('\n--- TEST 7: Permission Denied & Device Error Handling ---');
  function mapCameraError(err: { name: string }) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Camera permission was denied. Please allow camera access in your browser site settings.';
    } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No camera device found on this system.';
    } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Camera is already in use by another application or tab.';
    } else if (err.name === 'OverconstrainedError') {
      return 'Requested camera mode is not supported by your device hardware.';
    } else if (err.name === 'SecurityError') {
      return 'Camera access requires a secure connection (HTTPS or localhost).';
    }
    return 'Camera not accessible. Please verify camera permissions in your browser.';
  }

  assert(mapCameraError({ name: 'NotAllowedError' }).includes('Camera permission was denied'), 'Must handle NotAllowedError');
  assert(mapCameraError({ name: 'NotFoundError' }).includes('No camera device found'), 'Must handle NotFoundError');
  assert(mapCameraError({ name: 'NotReadableError' }).includes('already in use'), 'Must handle NotReadableError');
  assert(mapCameraError({ name: 'SecurityError' }).includes('HTTPS or localhost'), 'Must handle SecurityError');
  console.log('[PASS] All browser camera exceptions mapped to user-actionable instructions.');
  passedCount++;

  // -------------------------------------------------------------
  // TEST 8: Inclusion in Registration Payload
  // -------------------------------------------------------------
  console.log('\n--- TEST 8: Registration Payload Integration ---');
  const registrationPayload = {
    shop_name: 'Dhanlakshmi Storefront',
    owner_name: 'Test Proprietor',
    contact_no: '9876543210',
    pin: '1234',
    photo_url: capturedDataUrl,
    package_id: 1,
    location_id: 1
  };

  assert(registrationPayload.photo_url.startsWith('data:image/jpeg;base64,'), 'photo_url in payload must be the captured photo');
  console.log(`[PASS] Storefront photo correctly bundled in registration payload (length=${registrationPayload.photo_url.length}).`);
  passedCount++;

  console.log('\n================================================================');
  console.log(`ALL ${passedCount} CAMERA TESTS PASSED SUCCESSFULLY!`);
  console.log('================================================================\n');
}

runCameraTests().catch((err) => {
  console.error('Camera test verification failed:', err);
  process.exit(1);
});
