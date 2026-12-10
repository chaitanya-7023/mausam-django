import { useEffect, useRef } from 'react';
import { initSky, setSky } from '../lib/sky.jsx';
import { skyFor } from '../lib/weather-codes.jsx';

export function SkyCanvas({ wx, theme }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (canvasRef.current) initSky(canvasRef.current);
  }, []);

  useEffect(() => {
    if (canvasRef.current) initSky(canvasRef.current);
    setSky(wx ? skyFor(wx) : 'clear-day');
  }, [wx, theme]);

  return <canvas ref={canvasRef} id="sky" aria-hidden="true" />;
}
