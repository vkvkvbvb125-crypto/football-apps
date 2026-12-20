// 당겨서 새로고침용 — 기존 불러오기 함수들을 한꺼번에 다시 부르고, 끝나면 스피너를 내린다.
import { useState } from 'react';

export function useRefresh(load: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };
  return { refreshing, onRefresh };
}
