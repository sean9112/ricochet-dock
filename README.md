# 跳彈碼頭 · Ricochet Dock

俯視角坦克射擊網頁遊戲。子彈會在貨櫃之間反彈，算好角度從掩體後方出手。

- 30 關，分成白晝、黃昏、夜晚三個區域，每 10 關一艘旗艦
- 8 種敵方戰車，各有不同的移動、射擊與布雷方式
- 支援鍵盤滑鼠、手把與觸控；手機可加入主畫面以全螢幕遊玩
- 以 [Phaser 4](https://phaser.io) 繪製，音效與配樂全部由 Web Audio 即時合成

## 執行

不需要建置，任何靜態伺服器都可以：

```sh
python3 -m http.server 8000
```

然後開啟 <http://localhost:8000/>。網址加上 `#all` 可以解鎖全部關卡。

## 操作

| | 鍵盤滑鼠 | 觸控 |
|---|---|---|
| 移動 | W A S D／方向鍵 | 左半邊拖曳 |
| 瞄準 | 滑鼠 | 右半邊按住 |
| 射擊 | 左鍵／空白鍵 | 放開手指 |
| 暫停 | P／Esc | 右上角按鈕 |
| 全螢幕 | F | 右上角按鈕 |

## 測試

```sh
node tests/levels.mjs
node tests/sim.mjs
```

## 授權

Phaser 以 MIT 授權發佈，見 `vendor/PHASER-LICENSE.md`。
