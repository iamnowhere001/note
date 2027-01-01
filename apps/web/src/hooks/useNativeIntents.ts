/** 启动挂载 Android 原生入口（M185-05）：冷启 drain 一次 + 注册 `__noteNativeResume` + 回到前台补 drain */
import { useEffect } from 'react';
import { isAndroidShell } from '../app/runtime.ts';
import { drainNativeIntents, installNativeResume } from '../app/nativeIntents.ts';
import { requestComposeOpen } from '../app/composeOpenBus.ts';

interface Deps {
  navigate: (hash: string) => void;
  setPrefill: (text: string | null) => void;
}

export function useNativeIntents({ navigate, setPrefill }: Deps): void {
  useEffect(() => {
    if (!isAndroidShell()) return;
    const run = () => {
      void drainNativeIntents({ navigate, openComposer: requestComposeOpen, prefill: setPrefill });
    };
    run();
    const uninstall = installNativeResume(run);
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      uninstall();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [navigate, setPrefill]);
}
