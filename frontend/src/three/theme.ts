// 학교마다 다른 것은 여기 색·치수만. 건물 모양은 nodes.csv / edges.csv / floors.csv 에서 자동으로 만든다.
export const theme = {
  corridorWidth: 3,      // 복도 폭(m). 실제 값이 오면 데이터로 바꾼다
  classroom: { width: 10, depth: 8 },
  special: { width: 12, depth: 9 },
  hall: { width: 22, depth: 16, height: 7.5 },   // 복도에서 멀리 떨어진 특별실(체육관 등)은 별동으로
  attachMax: 12,         // 복도에서 이 거리(m)보다 멀면 별동 건물 + 연결 통로
  floorHeight: 4,
  colors: {
    brick: 0xa5573d, white: 0xefece5, glass: 0x9db7c4, frame: 0xe9e9e4, plaster: 0xf3efe7, wainscot: 0xb98a5c,
    roof: 0x9b9c98, stair: 0xd9d5cd, gym: 0xe0b178, board: 0x2f5a46, desk: 0xd3ad7f, deskLeg: 0x6b7176,
    grass: 0x7fae5e, yard: 0xcdbb98, track: 0xb5533f, pavement: 0xc9c6bf,
    shirt: 0xf6f6f3, pants: 0x2b3245, shoe: 0x2a2624, skin: [0xf1c9a5, 0xe8b992, 0xf3d2b3], hair: [0x1d1714, 0x2e2119, 0x3b2a1f, 0x141210],
  },
};
