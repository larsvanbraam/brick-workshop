import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { Environment, Grid } from '@react-three/drei';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function WorkshopEnvironment() {
  const [room] = useState(() => new RoomEnvironment());
  useEffect(() => () => room.dispose(), [room]);
  return (
    <Environment resolution={128}>
      <primitive object={room} dispose={null} />
    </Environment>
  );
}

/** The everyday light board: bright, even lighting over the baseplate and its stud grid. */
export function WorkshopStage({ buildArea, scenery }: { buildArea: number; scenery: object }) {
  const shadows = useThree((state) => state.gl.shadowMap);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    // The key light stands still, so its shadow map doesn't change as the camera moves: it is
    // redrawn when what casts shadows changes, rather than drawing the whole build again on
    // every frame of an orbit.
    shadows.autoUpdate = false;
    return () => {
      shadows.autoUpdate = true;
    };
  }, [shadows]);
  useEffect(() => {
    shadows.needsUpdate = true;
    invalidate();
  }, [shadows, invalidate, scenery, buildArea]);
  return (
    <>
      <color attach="background" args={['#eef0ee']} />
      <WorkshopEnvironment />
      <ambientLight intensity={1.1} />
      <hemisphereLight args={['#ffffff', '#a0ad9e', 1.2]} />
      <directionalLight
        position={[-8, 20, -12]}
        intensity={2.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-buildArea / 2 - 6}
        shadow-camera-right={buildArea / 2 + 6}
        shadow-camera-top={buildArea / 2 + 6}
        shadow-camera-bottom={-buildArea / 2 - 6}
        shadow-normalBias={0.04}
      />
      <directionalLight position={[12, 8, 8]} intensity={0.7} />
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[buildArea + 0.35, 0.3, buildArea + 0.35]} />
        <meshStandardMaterial color="#b6bfb6" roughness={0.8} />
      </mesh>
      <Grid
        position={[0, 0.003, 0]}
        args={[buildArea, buildArea]}
        cellSize={1}
        cellThickness={0.65}
        cellColor="#8f9d92"
        sectionSize={4}
        sectionThickness={1}
        sectionColor="#6f8274"
        fadeDistance={buildArea * 4.5}
        infiniteGrid={false}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.32, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#eef0ee" />
      </mesh>
    </>
  );
}
