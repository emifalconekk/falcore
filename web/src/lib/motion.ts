import { useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { tabOf } from '../ui/TabBar';

type Motion = '' | 'm-forward' | 'm-back' | 'm-tab';

function motionBetween(from: string, to: string, pop: boolean): Motion {
  if (pop) return 'm-back';
  return tabOf(from) !== tabOf(to) || to === tabOf(to) ? 'm-tab' : 'm-forward';
}

/**
 * How the next screen comes in: deeper slides in from the right, back from the left,
 * and switching tabs rises in place (MD/HIG navigation direction).
 */
export function useScreenMotion(): Motion {
  const { pathname } = useLocation();
  const pop = useNavigationType() === 'POP';
  const [state, setState] = useState<{ path: string; motion: Motion }>({ path: pathname, motion: '' });
  if (state.path !== pathname) {
    const motion = motionBetween(state.path, pathname, pop);
    setState({ path: pathname, motion });
    return motion;
  }
  return state.motion;
}
