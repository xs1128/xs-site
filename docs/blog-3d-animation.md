# 3D Animation Feature

## Overview

The blog features an interactive 3D terminal cube built with React Three Fiber that displays real-time blog statistics on its six faces.

## Tech Stack

- **Three.js** (`three@^0.183.2`) - Core 3D graphics library
- **React Three Fiber** (`@react-three/fiber@^9.5.0`) - React renderer for Three.js
- **React Three Drei** (`@react-three/drei@^10.7.7`) - Helper components and abstractions

## Component Structure

```
src/components/blog/
├── ThreeDCanvas.tsx              # Canvas wrapper and layout
├── SceneSkeleton.tsx             # Paper theatre shown while loading
└── scene/
    ├── InteractiveScene.tsx      # Main 3D scene (lighting, particles, controls)
    ├── stage.ts                  # Camera, colours and shapes shared by skeleton and scene
    ├── gpu.ts                    # Tells a real graphics chip from software
    ├── swell.ts                  # Shape of the sea, shared the same way
    ├── ignition.ts               # Clock of the intro
    ├── IntroDirector.tsx         # Runs that clock, pulls the camera back
    ├── paperShader.ts            # The paper picture and the wet paint edge in GLSL
    ├── CubeFace.tsx              # The awake face during the intro
    ├── atmosphere.ts             # Owns the GPU resources and uniforms of the sky and sea
    ├── skyShader.ts              # Sky GLSL: clouds, aurora, planet, moon, sun, meteors
    ├── oceanShader.ts            # Sea GLSL: swell, reflections, foam, plankton
    ├── palette.ts                # Sky colours by sun height
    ├── createNoise.ts            # Noise and ripple textures
    ├── SkyAndSea.tsx             # Sky dome and sea meshes
    ├── FrameGovernor.tsx         # Decides when to draw and at how many pixels
    ├── StarField.tsx             # Stars, hidden by clouds, planet and moon
    ├── Constellation.tsx         # Sagittarius, with a tooltip
    ├── CameraLens.tsx            # Glow, water on the glass, tone mapping
    ├── lens.ts                   # The drops and the sheet of water
    ├── rippleField.ts            # Simulated ripples around the cube
    ├── Drips.tsx                 # Drops that fall off the cube
    ├── Spray.tsx                 # Spray and bubbles when the camera meets the sea
    ├── TerminalCube.tsx          # The cube component
    ├── useTerminalStats.ts       # Data fetching hook
    └── createFaceTexture.ts      # Canvas texture helper
```

## Components

### ThreeDCanvas.tsx

**Purpose**: Wrapper component that manages layout, responsiveness, and canvas initialization.

**Key Features**:

- Uses `useIsMobile()` hook for responsive camera positioning
- Maintains flex layout to fill available space
- Handles border styling (all sides on desktop, no left border on mobile)
- Vintage yellow background (`colors.background`)

**Props**:

```typescript
interface ThreeDCanvasProps {
  isSmallScreen?: boolean;
}
```

### InteractiveScene.tsx

**Purpose**: Main 3D scene with lighting, background elements, and camera controls.

**Elements**:

- **Sky and sea** (`rich`): follow the visitor's clock: day, sunset, twilight, night
- **Plain** (toggle off): solid cream background with room lighting
- **Particles**: 50 floating octahedrons, glowing embers in the rich scene
- **OrbitControls**: Camera controls for user interaction
  - Drag to rotate view
  - Scroll/pinch to zoom (min: 3, max: 10)
  - No pan (disabled)

**Usage**:

```tsx
<InteractiveScene />
```

### TerminalCube.tsx

**Purpose**: The main 3D cube displaying blog stats on all six faces.

**Features**:

- Auto-rotates on Y axis when not interacting
- Smooth rotation with `useFrame()` hook
- Six faces with different content
- Canvas textures created programmatically

**Faces** (in order: right, left, top, bottom, front, back):

1. **POSTS** - Total post count (real data)
2. **CATEGORIES** - Series/category count (real data)
3. **LAST UPDATE** - Most recent post date (real data)
4. **PICTURES** - Picture count (real data)
5. **VISITS** - All-time GoatCounter total (real data, `—` when unavailable)
6. **© [YEAR] / BLOG v1.0** - Copyright and version (dynamic/static)

**Props**:

```typescript
interface TerminalCubeProps {
  stats: TerminalStats;
}
```

**TerminalStats Interface**:

```typescript
interface TerminalStats {
  postCount: number;
  categoryCount: number;
  lastUpdate: string;
  pictureCount: number;
  totalViews: number | null;
  isLoading: boolean;
}
```

### useTerminalStats.ts

**Purpose**: Custom hook that fetches blog statistics from Supabase.

**Queries**:

- Posts count from `posts` table
- Categories count from `series` table
- Latest post date from `posts` table
- Pictures count from `pictures` table
- Visit total from `/blog/api/visits`, which proxies GoatCounter's `TOTAL.json`

**Usage**:

```tsx
const stats = useTerminalStats();
// Returns: { postCount, categoryCount, lastUpdate, pictureCount, totalViews, isLoading }
```

### createFaceTexture.ts

**Purpose**: Helper function that creates HTML5 canvas textures for cube faces.

**Function**:

```typescript
function createFaceTexture(config: FaceTextConfig): THREE.CanvasTexture;

interface FaceTextConfig {
  mainText: string; // Top text (e.g., "POSTS")
  valueText?: string; // Center large text (e.g., "42")
  subtext?: string; // Bottom text (e.g., "BLOG v1.0")
}
```

**Style**:

- Canvas size: 512x512 pixels (crisp text)
- Background: Black (#000000)
- Text color: Terminal green (#00FF00)
- Font: Roboto Mono (monospace)
- Glow effect: Canvas shadow blur

## Responsive Behavior

### Desktop (width ≥ 480px)

- 3D canvas appears to the right of Categories section
- Grid layout: Categories (30%), 3D Canvas (70%)
- Left border visible
- All borders visible (top, right, bottom, left)

### Mobile (width < 480px)

- 3D canvas appears above Categories section
- Stacked vertical layout (100% width each)
- No left border (full width)
- Camera positioned further back (z: 5 vs 4)

## Styling

### Colors

- **Background**: `colors.background` (#F2E9D8) - vintage yellow/cream
- **Cube faces**: Black (#000000)
- **Text**: Terminal green (#00FF00)
- **Particles**: Accent color with transparency
- **Borders**: rgba(0, 0, 0, 0.08)

### Border Styling

```tsx
borderTop: '1px solid rgba(0, 0, 0, 0.08)';
borderRight: '1px solid rgba(0, 0, 0, 0.08)';
borderBottom: '1px solid rgba(0, 0, 0, 0.08)';
borderLeft: isSmallScreen ? 'none' : '1px solid rgba(0, 0, 0, 0.08)';
```

## Integration Points

### BlogExpandedContent.tsx

The 3D canvas is integrated into `BlogExpandedContent`:

```tsx
{
  /* Mobile: 3D Animation Section first, Desktop: Categories first */
}
{
  isSmallScreen && <ThreeDCanvas isSmallScreen={isSmallScreen} />;
}

{
  /* Featured Series Section */
}
<div style={sectionStyle}>
  <h2 style={headerStyle}>Categories</h2>
  <div style={contentStyle}>
    <SeriesGrid isSmallScreen={isSmallScreen} />
  </div>
</div>;

{
  /* Desktop: 3D Animation Section second */
}
{
  !isSmallScreen && <ThreeDCanvas isSmallScreen={isSmallScreen} />;
}
```

## Sky and Sea

- The costly sky (clouds, aurora, haze) is a panorama painted in 32 strips, one per frame. The scene blends between the two newest finished copies. The dome and the sea both read it, so the water always mirrors the sky on screen.
- The panorama's alpha is how much sky shows through the clouds. Stars, sun and moon multiply by it.
- Colours are linear HDR. `CameraLens` lets values above `THRESHOLD` glow, then tone maps.
- The cube's reflection is a ray against one box in the sea shader, not a second render.
- Ripples are simulated (`RippleField`): a height grid around the cube obeying the wave equation plus surface tension. Drips from the cube, the pointer and the camera add drops to it. Never fake a ring with a growing circle: it has one hoop, no cause and no interference.
- Below the surface the dome turns into deep water, so the bottom face stays readable.
- The camera is a real object in the water: `Atmosphere.meetSea` compares it with the swell. `SWELL` drives both the shader and that test. Crossing the surface splashes, and surfacing leaves drops on the lens for a few seconds.
- Reduced motion freezes everything, skips the splash, and stops drawing once the scene has settled.

### Loading and intro

- The look is hand-made on purpose: cut paper, a sleeping cube, wet paint. No terminals, grids or neon here.
- `SceneSkeleton` is DOM and SVG, placed by the scene's own camera maths (`stage.ts`, `swell.ts`). The scene starts as the same picture in WebGL, so the swap is invisible. Change a shape or colour there, never in one of the two.
- Those two files must stay free of three.js, or the skeleton waits for the download it covers.
- The cube's angle is always page time times `CUBE_TURN`, in both. The skeleton animates transform and opacity only, because compiling shaders blocks the main thread.
- The theatre always plays in full (`SHOW_MS`, longer than its entrance) before the scene comes in: on load, when the panel is enlarged or closed, and when the box is resized. `SceneCanvas` numbers each showing; `Ignition.rewind` and `Atmosphere.rest` put the scene back to the paper picture, camera included.
- `Ignition` then spreads paint from the cube over the sea and up the sky. Glow stays off until the paper is gone: paper is brighter than its threshold.
- `paper()` undoes ACES for the paper colours, so they match their CSS. It assumes the exposure in `ThreeDCanvas`.
- Reduced motion skips the intro.

### Cost to visitors

- Three.js downloads only once the scene's box is on screen (`SceneOnceVisible`).
- Full speed while the pointer moves on the scene, 30 fps otherwise, nothing when it is off screen or the tab is hidden.
- `FrameGovernor` cuts the pixel ratio when the GPU cannot keep up.
- No GPU means the plain scene by default (`hasGpu`). The toggle still turns the sea on.
- `Quality`: `high` on desktop, `light` on phones, `minimal` for software rendering (small panorama, half pixels, no lens effects).
- Motion uses `delta`, never a fixed step per frame: the frame rate changes.
- GLSL: never `pow()` a value that can go below zero. It gives NaN, and bloom spreads one bad pixel over the whole picture.

## Performance Considerations

- **Textures**: Created once on mount, memoized to prevent recreation
- **Canvas Size**: 512x512 for crisp text without excessive memory
- **Cleanup**: Textures disposed on unmount
- **Animation**: Uses R3F's optimized `useFrame()` hook
- **Data Fetching**: Supabase queries run once on mount
- **Resize Handling**: Efficient camera aspect ratio updates

## Future Enhancements

- Add more complex 3D objects/models (GLTFLoader)
- Add particle systems around the cube
- Click face to navigate to related pages
- Add sound effects on rotation
- Performance optimization (LOD, instancing for many cubes)

## Troubleshooting

### Cube Not Visible

- Check browser console for WebGL errors
- Verify Three.js dependencies are installed
- Ensure Canvas size is not zero (flex parent with minHeight: 0)

### Text Not Appearing

- Verify `useTerminalStats` is fetching data correctly
- Check canvas texture creation (see console for errors)
- Ensure font (Roboto Mono) is loaded

### Performance Issues

- Reduce particle count (currently 50)
- Decrease canvas texture resolution
- Simplify lighting setup
- Check for memory leaks (texture disposal)

### Data Not Loading

- Verify Supabase connection in `useTerminalStats.ts`
- Check table names and permissions
- Inspect browser network tab for failed queries

## Dependencies

Install required packages:

```bash
bun add three@^0.183.2 @react-three/fiber@^9.5.0 @react-three/drei@^10.7.7
```

TypeScript types are included with these packages.
