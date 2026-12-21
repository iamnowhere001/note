/** 缓存页的本机存储概况：进入页面或清理后重新读取 */
import { useEffect, useState } from 'react';
import { readStorageFacts, type StorageFacts } from '../domain/transfer/storage-facts.ts';

const EMPTY: StorageFacts = {
  usage: null,
  quota: null,
  persisted: null,
  persistSupported: false,
  imageCount: null,
  imageBytes: null,
};

export function useStorageFacts(tick = 0): StorageFacts {
  const [facts, setFacts] = useState<StorageFacts>(EMPTY);
  useEffect(() => {
    let alive = true;
    void readStorageFacts().then((next) => {
      if (alive) setFacts(next);
    });
    return () => {
      alive = false;
    };
  }, [tick]);
  return facts;
}