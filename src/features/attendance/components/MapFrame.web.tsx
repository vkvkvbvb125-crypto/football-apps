// 웹 미리보기용 틀 — 앱과 같은 HTML 을 iframe 에 띄운다. sandbox 라 새 창을 열거나 앱 화면을 다른 주소로 옮길 수 없다.
// allow-same-origin 이 없으면 브라우저가 Referer 를 보내지 않아 카카오가 도메인을 확인하지 못한다(재 봄). 그래서 이 틀은 앱과 같은 출처로 돈다.
import { useEffect, useImperativeHandle, useRef } from 'react';
import type { MapFrameProps } from './MapFrame';

export function MapFrame({ ref, html, onMessage }: MapFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  useImperativeHandle(ref, () => ({ send: (json) => frame.current?.contentWindow?.postMessage(json, '*') }), []);
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source && e.source === frame.current?.contentWindow) onMessage(e.data);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onMessage]);
  return <iframe ref={frame} title="카카오 지도" sandbox="allow-scripts allow-same-origin" srcDoc={html} style={{ flex: 1, width: '100%', height: '100%', border: 0 }} />;
}
