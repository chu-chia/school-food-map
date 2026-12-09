import { Component, type ReactNode } from 'react';

interface Props {
  onError: (reason: string) => void;
  children: ReactNode;
}

/** 地圖元件出錯時只停用地圖，清單與篩選照常運作（§4.1） */
export class MapErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error('[MapView]', error);
    this.props.onError('地圖發生錯誤，已切換為清單模式。');
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
