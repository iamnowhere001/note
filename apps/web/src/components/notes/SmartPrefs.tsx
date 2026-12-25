import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { readRelatedEnabled, subscribeSmartPrefs } from '../../domain/prefs/smartPrefs.ts';

const RelatedEnabledContext = createContext<boolean | null>(null);

/** 智能开关只订阅一次，笔记通过 context 读取，避免上万张卡各自注册监听 */
export function SmartPrefsProvider({ children }: { children: ReactNode }) {
  const [relatedOn, setRelatedOn] = useState(readRelatedEnabled);
  useEffect(() => subscribeSmartPrefs(() => setRelatedOn(readRelatedEnabled())), []);
  return <RelatedEnabledContext.Provider value={relatedOn}>{children}</RelatedEnabledContext.Provider>;
}

export function useRelatedEnabled(): boolean {
  const value = useContext(RelatedEnabledContext);
  return value ?? readRelatedEnabled();
}
