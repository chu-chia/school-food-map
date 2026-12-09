// 網站文案：組員可直接修改這個檔案，不用碰元件程式

export const COURSE = {
  name: '實用中文',
  assignment: '繪製校園地圖企劃書',
};

/** 團隊成員：name 必填，role 選填，例如「資料蒐集、拍照」 */
export const TEAM_MEMBERS: { name: string; role?: string }[] = [];

/** 學長姐的建議：會顯示在「學生小撇步」頁最上方；沒有內容時不顯示該區塊 */
export const STUDENT_TIPS: { title: string; body: string }[] = [];
