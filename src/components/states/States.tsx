// 畫面狀態見開發文件 §12.1

export function LoadingList() {
  return (
    <div className="shop-list" aria-busy="true" aria-label="載入中">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="state" role="alert">
      <p>資料載入失敗</p>
      <p className="muted">{message}</p>
      <button type="button" className="primary-button" onClick={onRetry}>
        重試
      </button>
    </div>
  );
}

export function EmptyState({ summary, onClear }: { summary: string[]; onClear: () => void }) {
  return (
    <div className="state">
      <p>找不到符合條件的店家</p>
      {summary.length > 0 && <p className="muted">目前條件：{summary.join('、')}</p>}
      <button type="button" className="primary-button" onClick={onClear}>
        清除篩選
      </button>
    </div>
  );
}

export function ShopNotFound({ onBack }: { onBack: () => void }) {
  return (
    <div className="state">
      <p>這間店不存在或已歇業</p>
      <button type="button" className="primary-button" onClick={onBack}>
        回到清單
      </button>
    </div>
  );
}

export function MapUnavailable({ reason }: { reason: string }) {
  return (
    <div className="map-unavailable" role="status">
      <p>{reason}</p>
      <p className="muted">仍可使用左側（手機為下方）的清單瀏覽所有店家。</p>
    </div>
  );
}
