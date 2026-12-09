import { useUiStore } from '../../store/uiStore';

/** 收藏存在瀏覽器（localStorage），未來改存後端（S-6） */
export function FavoriteButton({ shopId, name }: { shopId: string; name: string }) {
  const isFav = useUiStore((s) => s.favorites.includes(shopId));
  const toggle = useUiStore((s) => s.toggleFavorite);
  return (
    <button
      type="button"
      className="fav-button"
      aria-pressed={isFav}
      aria-label={isFav ? `取消收藏 ${name}` : `收藏 ${name}`}
      title={isFav ? '取消收藏' : '收藏'}
      onClick={() => toggle(shopId)}
    >
      {isFav ? '★' : '☆'}
    </button>
  );
}
