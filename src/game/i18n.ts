import type { Locale } from './types';

export interface Translations {
  langToggleLabel: string;
  langToggleAria: string;
  menu: {
    best: string;
    ding: string;
    dingTooltip: string;
    musicOn: string;
    musicOff: string;
    musicOnAria: string;
    musicOffAria: string;
    fullscreenEnter: string;
    fullscreenExit: string;
    launchGame: string;
    rules: string;
    touchHint: string;
  };
  select: {
    title: string;
    back: string;
    play: string;
    selected: string;
    choose: string;
    pampiRole: string;
    jonsiRole: string;
    chooseRunnerAria: string;
  };
  rules: {
    title: string;
    close: string;
    controlTitle: string;
    controlBody: string;
    flowersTitle: string;
    blueLabel: string;
    violetLabel: string;
    goldLabel: string;
    hazardsTitle: string;
    hazardsBody: string;
    shieldTitle: string;
    shieldBody: string;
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
    langToggleAria: string;
  };
  countdown: {
    go: string;
  };
  pause: {
    title: string;
    resume: string;
    restart: string;
    character: string;
    home: string;
    musicOn: string;
    musicOff: string;
    fullscreen: string;
    exitFullscreen: string;
  };
  summary: {
    reviveTitle: string;
    gameOverTitle: string;
    distanceLabel: string;
    bestLabel: string;
    flowersLabel: string;
    multiplierLabel: string;
    dingUnit: string;
    reviveBtn: (cost: number) => string;
    noRevivesBtn: string;
    endRunBtn: string;
    restartBtn: string;
    homeBtn: string;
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
      ding: 'DING',
      dingTooltip: 'Use DING to revive during a run',
      musicOn: 'MUSIC ON',
      musicOff: 'MUSIC OFF',
      musicOnAria: 'Turn music off',
      musicOffAria: 'Turn music on',
      fullscreenEnter: 'Enter fullscreen',
      fullscreenExit: 'Exit fullscreen',
      launchGame: 'LAUNCH GAME',
      rules: 'RULES',
      touchHint: 'TAP & HOLD TO FLY · RELEASE TO GLIDE',
    },
    select: {
      title: 'CHOOSE RUNNER',
      back: 'BACK',
      play: 'PLAY',
      selected: 'SELECTED',
      choose: 'SELECT',
      pampiRole: 'SOLAR GLIDER',
      jonsiRole: 'STORM STRIDER',
      chooseRunnerAria: 'Choose your runner',
    },
    rules: {
      title: 'RULES',
      close: 'CLOSE',
      controlTitle: 'FLIGHT CONTROL',
      controlBody: 'Tap and hold anywhere to fire the crystal wings and ascend. Release to glide across ramparts and voids.',
      flowersTitle: 'LOTUS FLOWERS',
      blueLabel: '10 DING',
      violetLabel: '100 DING',
      goldLabel: '10 000 DING',
      hazardsTitle: 'OBSTACLES',
      hazardsBody: 'Stay clear of solid walls, tower sides, brazier stone bases, and magic beams. Run safely along roofs and archway tops.',
      shieldTitle: 'DIAMOND AURA',
      shieldBody: 'Lasts 5 seconds. Deflects magic beams and brazier flames only. Solid walls and stone bases always stop you.',
    },
    hud: {
      distance: 'DIST',
      score: 'SCORE',
      mult: 'MULT',
      blueLotusTitle: 'Blue Lotus · 10 DING',
      violetLotusTitle: 'Violet Lotus · 100 DING',
      goldLotusTitle: 'Gold Lotus · 10 000 DING',
      auraLabel: 'AURA',
      pauseAria: 'Pause game',
      musicOnAria: 'Turn music off',
      musicOffAria: 'Turn music on',
      fullscreenEnter: 'Enter fullscreen',
      fullscreenExit: 'Exit fullscreen',
      langToggleAria: 'Switch language to Vietnamese',
    },
    countdown: {
      go: 'GO!',
    },
    pause: {
      title: 'PAUSED',
      resume: 'RESUME',
      restart: 'RESTART',
      character: 'CHARACTER',
      home: 'HOME',
      musicOn: 'MUSIC ON',
      musicOff: 'MUSIC OFF',
      fullscreen: 'FULLSCREEN',
      exitFullscreen: 'EXIT FULL',
    },
    summary: {
      reviveTitle: 'WING BROKEN',
      gameOverTitle: 'GAME OVER',
      distanceLabel: 'DISTANCE',
      bestLabel: 'BEST',
      flowersLabel: 'FLOWERS',
      multiplierLabel: 'MULT',
      dingUnit: 'DING',
      reviveBtn: (cost: number) => `REVIVE · ${cost.toLocaleString()} DING`,
      noRevivesBtn: 'REVIVE',
      endRunBtn: 'END RUN',
      restartBtn: 'RESTART',
      homeBtn: 'HOME',
    },
    rotate: {
      title: 'LANDSCAPE ONLY',
      description: 'Rotate your device sideways to play HOAMIND — WIND RUNNERS in full landscape view.',
      enterFullscreen: 'FULLSCREEN',
    },
  },
  vn: {
    langToggleLabel: 'EN / VN',
    langToggleAria: 'Chuyển ngôn ngữ sang Tiếng Anh',
    menu: {
      best: 'KỶ LỤC',
      ding: 'DING',
      dingTooltip: 'Dùng DING để hồi sinh trong lượt chạy',
      musicOn: 'NHẠC BẬT',
      musicOff: 'NHẠC TẮT',
      musicOnAria: 'Tắt nhạc nền',
      musicOffAria: 'Bật nhạc nền',
      fullscreenEnter: 'Toàn màn hình',
      fullscreenExit: 'Thoát toàn màn hình',
      launchGame: 'BẮT ĐẦU',
      rules: 'LUẬT CHƠI',
      touchHint: 'CHẠM & GIỮ ĐỂ BAY · THẢ ĐỂ LƯỢN',
    },
    select: {
      title: 'CHỌN NHÂN VẬT',
      back: 'QUAY LẠI',
      play: 'CHƠI NGAY',
      selected: 'ĐÃ CHỌN',
      choose: 'CHỌN',
      pampiRole: 'ĐÔI CÁNH MẶT TRỜI',
      jonsiRole: 'CHIẾN BINH GIÓ',
      chooseRunnerAria: 'Chọn nhân vật chạy',
    },
    rules: {
      title: 'LUẬT CHƠI',
      close: 'ĐÓNG',
      controlTitle: 'ĐIỀU KHIỂN BAY',
      controlBody: 'Chạm và giữ màn hình để kích hoạt cánh tinh thể và bay lên. Thả tay để lượn qua khe vực và tường thành.',
      flowersTitle: 'HOA SEN PHA LÊ',
      blueLabel: '10 DING',
      violetLabel: '100 DING',
      goldLabel: '10 000 DING',
      hazardsTitle: 'CHƯỚNG NGẠI VẬT',
      hazardsBody: 'Tránh tường thành, hông tháp, chân lò than đá và tia sáng ma thuật. Bạn có thể chạy an toàn trên mái nhà và đỉnh cổng vòm.',
      shieldTitle: 'KHIÊN KIM CƯƠNG',
      shieldBody: 'Kéo dài 5 giây. Chỉ chặn tia ma thuật và ngọn lửa trên lò than. Tường và bệ đá vẫn chặn trực diện.',
    },
    hud: {
      distance: 'QUÃNG',
      score: 'ĐIỂM',
      mult: 'HỆ SỐ',
      blueLotusTitle: 'Hoa Xanh · 10 DING',
      violetLotusTitle: 'Hoa Tím · 100 DING',
      goldLotusTitle: 'Hoa Vàng · 10 000 DING',
      auraLabel: 'KHIÊN',
      pauseAria: 'Tạm dừng',
      musicOnAria: 'Tắt nhạc nền',
      musicOffAria: 'Bật nhạc nền',
      fullscreenEnter: 'Toàn màn hình',
      fullscreenExit: 'Thoát toàn màn hình',
      langToggleAria: 'Chuyển ngôn ngữ sang Tiếng Anh',
    },
    countdown: {
      go: 'CHẠY!',
    },
    pause: {
      title: 'TẠM DỪNG',
      resume: 'TIẾP TỤC',
      restart: 'CHƠI LẠI',
      character: 'NHÂN VẬT',
      home: 'TRANG CHỦ',
      musicOn: 'NHẠC BẬT',
      musicOff: 'NHẠC TẮT',
      fullscreen: 'TOÀN MH',
      exitFullscreen: 'THOÁT MH',
    },
    summary: {
      reviveTitle: 'GÃY CÁNH',
      gameOverTitle: 'KẾT THÚC',
      distanceLabel: 'QUÃNG ĐƯỜNG',
      bestLabel: 'KỶ LỤC',
      flowersLabel: 'HOA THU THẬP',
      multiplierLabel: 'HỆ SỐ',
      dingUnit: 'DING',
      reviveBtn: (cost: number) => `HỒI SINH · ${cost.toLocaleString()} DING`,
      noRevivesBtn: 'HỒI SINH',
      endRunBtn: 'KẾT THÚC',
      restartBtn: 'CHƠI LẠI',
      homeBtn: 'TRANG CHỦ',
    },
    rotate: {
      title: 'CHỈ HỖ TRỢ NGANG',
      description: 'Hãy xoay ngang thiết bị để chơi HOAMIND — WIND RUNNERS toàn màn hình.',
      enterFullscreen: 'TOÀN MÀN HÌNH',
    },
  },
};
