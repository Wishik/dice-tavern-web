import { useEffect, useState } from 'react';
import { soyMasterDe } from './alijos';

/** true si el usuario es el máster de la partida de este personaje (también con su propio personaje). */
export function useSoyMaster(pj: string): boolean {
  const [si, setSi] = useState(false);
  useEffect(() => { let vivo = true; soyMasterDe(pj).then((x) => vivo && setSi(x)).catch(() => {}); return () => { vivo = false; }; }, [pj]);
  return si;
}
