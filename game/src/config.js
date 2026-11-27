// Sunchaser Valley — shared constants for the whole game.
// One place for the numbers every other module reads: canvas size, flight
// model limits, course size and the scoring table.

export const VIEW = {
  width: 1280,
  height: 800,
  fovDeg: 74,           // horizontal-ish field of view the projector uses
  horizonBase: 0.44,    // fraction of height where the horizon sits at level flight
};

export const WORLD = {
  seed: 20261126,
  runway: { x: 0, zStart: -60, zEnd: 940, halfWidth: 17 }, // asphalt strip, heading north (+z)
  valleyHalfWidth: 1500,  // beyond this the ridges climb fast
  ceiling: 900,           // soft altitude ceiling in metres
};

export const FLIGHT = {
  maxSpeed: 68,           // m/s at full throttle
  idleSpeed: 0,
  rotateSpeed: 27,        // m/s where the nose can lift
  stallSpeed: 15,         // m/s below which the wing drops
  groundRoll: 3.2,        // m/s^2 acceleration on the runway at full throttle
  airAccel: 5.5,
  drag: 0.055,
  maxBankDeg: 58,
  bankRateDeg: 130,       // how fast the wings roll per second of input
  turnFactor: 0.0115,     // heading change per degree of bank per m/s
  maxPitchDeg: 19,
  minPitchDeg: -17,
  pitchRateDeg: 55,
  landMaxSpeed: 33,       // fastest touchdown that still counts as a landing
  landMaxSink: 4.2,       // m/s of descent a landing gear forgives
};

export const COURSE = {
  ringCount: 8,
  ringRadius: 27,         // metres; fly through the hoop
  ringScore: 500,
  cleanRingBonus: 150,    // extra when passing near the centre
  landingBonus: 1200,
  timeBonusPerSecond: 6,  // subtracted from a 240 s par budget at the end
  parSeconds: 240,
};

export const COLOURS = {
  skyTop: '#1d3a6e',
  skyMid: '#7fb0dd',
  skyLow: '#f7c873',
  sunCore: '#fff3c4',
  sunGlow: 'rgba(255, 190, 90, 0.55)',
  hud: '#8dff9a',
  hudAmber: '#ffcf6e',
  panel: '#20242c',
  panelEdge: '#3c434f',
};
