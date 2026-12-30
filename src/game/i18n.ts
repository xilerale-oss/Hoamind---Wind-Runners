import type { Locale } from './types';

export interface Translations {
  langToggleLabel: string;
  langToggleAria: string;
  menu: {
    best: string;
    dings: string;
    dingsTooltip: string;
    musicOn: string;
    musicOff: string;
    musicOnAria: string;
    musicOffAria: string;
    fullscreenEnter: string;
    fullscreenExit: string;
    chooseRunnerAria: string;
    selected: string;
    select: string;
    launchGame: string;
    touchHint: string;
  };
  hud: {
    distance: string;
    score: string;
    mult: string;
    blueLotusTitle: string;
    violetLotusTitle: string;
    goldLotusTitle: string;
    auraLabel: string;
    pauseAria: string;
    musicOnAria: string;
    musicOffAria: string;
    fullscreenEnter: string;
    fullscreenExit: string;
    tiers: Record<1 | 2 | 3 | 4, string>;
  };
  countdown: {
    go: string;
  };
  pause: {
    title: string;
    resume: string;
    restart: string;
    musicOn: string;
    musicOff: string;
    fullscreen: string;
    exitFullscreen: string;
    menu: string;
  };
  summary: {
    reviveTitle: string;
    gameOverTitle: string;
    distanceLabel: string;
    flowersLabel: string;
    multiplierLabel: string;
    reviveBtn: (cost: number) => string;
    noRevivesBtn: string;
    endRunBtn: string;
    restartBtn: string;
    menuBtn: string;
  };
  rotate: {
    title: string;
    description: string;
    enterFullscreen: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    langToggleLabel: 'EN / VN',
    langToggleAria: 'Switch language to Vietnamese',
    menu: {
      best: 'Best',
      dings: 'Dings',
      dingsTooltip: 'Spendable Dings for revives',
      musicOn: 'Music On',
      musicOff: 'Music Off',
      musicOnAria: 'Turn music off',
      musicOffAria: 'Turn music on',
      fullscreenEnter: 'Enter fullscreen',
      fullscreenExit: 'Exit fullscreen',
      chooseRunnerAria: 'Choose your runner',
      selected: 'Selected',
      select: 'Select',
      launchGame: 'Launch Game',
      touchHint: 'Tap & Hold to Fly · Release to Glide',
    },
    hud: {
      distance: 'Distance',
      score: 'Score',
      mult: 'Mult',
      blueLotusTitle: 'Blue Lotus (10)',
      violetLotusTitle: 'Violet Lotus (100)',
      goldLotusTitle: 'Gold Lotus (10,000)',
      auraLabel: 'Aura',
      pauseAria: 'Pause game',
      musicOnAria: 'Turn music off',
      musicOffAria: 'Turn music on',
      fullscreenEnter: 'Enter fullscreen',
      fullscreenExit: 'Exit fullscreen',
      tiers: {
        1: 'Dawn',
        2: 'Breeze',
        3: 'Gale',
        4: 'Tempest',
      },
    },
    countdown: {
      go: 'GO!',
    },
    pause: {
      title: 'Paused',
      resume: 'Resume',
      restart: 'Restart',
      musicOn: 'Music On',
      musicOff: 'Music Off',
      fullscreen: 'Fullscreen',
      exitFullscreen: 'Exit Fullscreen',
      menu: 'Menu',
    },
    summary: {
      reviveTitle: 'Wing Broken',
      gameOverTitle: 'Game Over',
      distanceLabel: 'Distance',
      flowersLabel: 'Flowers',
      multiplierLabel: 'Multiplier',
      reviveBtn: (cost: number) => `Revive · ${cost.toLocaleString()}`,
      noRevivesBtn: 'Revive',
      endRunBtn: 'End Run',
      restartBtn: 'Restart',
      menuBtn: 'Menu',
    },
    rotate: {
      title: 'Landscape Only',
      description: 'Rotate your device sideways to play Hoamind - Wind Runners in full landscape view.',
      enterFullscreen: 'Enter Fullscreen',
    },
  },
  vn: {
    langToggleLabel: 'EN / VN',
    langToggleAria: 'Chuyển ngôn ngữ sang Tiếng Anh',
    menu: {
      best: 'Kỷ lục',
      dings: 'Ding',
      dingsTooltip: 'Dùng Ding để hồi sinh',
      musicOn: 'Nhạc Bật',
      musicOff: 'Nhạc Tắt',
      musicOnAria: 'Tắt nhạc nền',
      musicOffAria: 'Bật nhạc nền',
      fullscreenEnter: 'Toàn màn hình',
      fullscreenExit: 'Thoát toàn màn hình',
      chooseRunnerAria: 'Chọn nhân vật',
      selected: 'Đã chọn',
      select: 'Chọn',
      launchGame: 'Bắt Đầu',
      touchHint: 'Chạm & Giữ để Bay · Thả để Lượn',
    },
    hud: {
      distance: 'Quãng đường',
      score: 'Điểm',
      mult: 'Hệ số',
      blueLotusTitle: 'Hoa Xanh (10)',
      violetLotusTitle: 'Hoa Tím (100)',
      goldLotusTitle: 'Hoa Vàng (10.000)',
      auraLabel: 'Khiên',
      pauseAria: 'Tạm dừng',
      musicOnAria: 'Tắt nhạc nền',
      musicOffAria: 'Bật nhạc nền',
      fullscreenEnter: 'Toàn màn hình',
      fullscreenExit: 'Thoát toàn màn hình',
      tiers: {
        1: 'Bình minh',
        2: 'Gió nhẹ',
        3: 'Cuồng phong',
        4: 'Bão tố',
      },
    },
    countdown: {
      go: 'CHẠY!',
    },
    pause: {
      title: 'Tạm Dừng',
      resume: 'Tiếp Tục',
      restart: 'Chơi Lại',
      musicOn: 'Nhạc Bật',
      musicOff: 'Nhạc Tắt',
      fullscreen: 'Toàn Màn Hình',
      exitFullscreen: 'Thoát Toàn MH',
      menu: 'Trang Chủ',
    },
    summary: {
      reviveTitle: 'Gãy Cánh',
      gameOverTitle: 'Kết Thúc',
      distanceLabel: 'Quãng đường',
      flowersLabel: 'Hoa thu thập',
      multiplierLabel: 'Hệ số nhân',
      reviveBtn: (cost: number) => `Hồi sinh · ${cost.toLocaleString()}`,
      noRevivesBtn: 'Hồi sinh',
      endRunBtn: 'Kết thúc',
      restartBtn: 'Chơi lại',
      menuBtn: 'Trang chủ',
    },
    rotate: {
      title: 'Chỉ Hỗ Trợ Ngang',
      description: 'Hãy xoay ngang thiết bị để chơi Hoamind - Wind Runners toàn màn hình.',
      enterFullscreen: 'Toàn Màn Hình',
    },
  },
};
