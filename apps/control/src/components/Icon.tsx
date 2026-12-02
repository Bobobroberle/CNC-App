import {
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  AlignEndHorizontalIcon,
  AlignEndVerticalIcon,
  AlignStartHorizontalIcon,
  AlignStartVerticalIcon,
  ArrowDownToLineIcon,
  BoxSelectIcon,
  CameraIcon,
  ChevronLeftIcon,
  CircleIcon,
  CogIcon,
  CopyIcon,
  EllipsisIcon,
  EyeIcon,
  EyeOffIcon,
  FileDownIcon,
  FileTextIcon,
  FlipHorizontal2Icon,
  FlipVertical2Icon,
  GroupIcon,
  KeyboardIcon,
  LayersIcon,
  ListIcon,
  MagnetIcon,
  MapPinIcon,
  MoveIcon,
  PlayIcon,
  RectangleHorizontalIcon,
  RotateCcwSquareIcon,
  RotateCwSquareIcon,
  RulerIcon,
  ScanIcon,
  SearchIcon,
  ShapesIcon,
  SlidersHorizontalIcon,
  StarIcon,
  StepForwardIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  Trash2Icon,
  TypeIcon,
  Undo2Icon,
  UngroupIcon,
  Redo2Icon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';

/** Line icons (24 × 24, stroke = currentColor). Always shown next to a text label. */
const PATHS = {
  drive:
    'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  job: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  machine: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  play: 'M8 5l11 7-11 7z',
  step: 'M6 5l8 7-8 7zM17 5v14',
  frame: 'M4 4h16v16H4zM4 9h3M17 9h3M9 4v3M9 17v3',
  zero: 'M12 2v4M12 18v4M2 12h4M18 12h4M12 8a4 4 0 100 8 4 4 0 000-8z',
  tool: 'M9 2h6v8H9zM10 10v8l2 4 2-4v-8M10 13l4 2M10 16l4 2',
  feed: 'M12 5v14M5 12h14',
  spindle:
    'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 3v5M12 16v5M3 12h5M16 12h5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  deviation: 'M3 17l5-5 4 4 8-8M15 8h5v5',
  camera: 'M4 7h4l2-3h4l2 3h4v12H4zM12 10a3 3 0 100 6 3 3 0 000-6z',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  follow: 'M12 2v4M12 18v4M2 12h4M18 12h4M12 8a4 4 0 100 8 4 4 0 000-8z',
  rapid: 'M2 12h4M10 12h4M18 12h4',
  goto: 'M12 21s-6-5.4-6-10a6 6 0 1112 0c0 4.6-6 10-6 10zM12 9a2 2 0 100 4 2 2 0 000-4z',
  edge: 'M4 19h16M4 19L17 6M11.5 19a7.5 7.5 0 00-2.2-5.3',
  measure: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4',
  clamp: 'M6 4h11v4H10v8h7v4H6zM14 8v2M14 14v2M17 10h4M17 14h4',
  stick: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 9a3 3 0 100 6 3 3 0 000-6z',
  back: 'M15 5l-7 7 7 7',
  wide: 'M4 5h16v14H4zM9 9l-3 3 3 3M15 9l3 3-3 3',
  rect: 'M4 6h16v12H4z',
  circle: 'M12 4a8 8 0 100 16 8 8 0 000-16z',
  slot: 'M8 8h8a4 4 0 010 8H8a4 4 0 010-8z',
  grid: 'M7 5a2 2 0 100 4 2 2 0 000-4zM17 5a2 2 0 100 4 2 2 0 000-4zM7 15a2 2 0 100 4 2 2 0 000-4zM17 15a2 2 0 100 4 2 2 0 000-4z',
  ellipse: 'M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6z',
  spiral:
    'M12 12a1.5 1.5 0 011.5-1.5 3 3 0 013 3 4.5 4.5 0 01-4.5 4.5 6 6 0 01-6-6 7.5 7.5 0 017.5-7.5 9 9 0 019 9',
  nest: 'M3 3h10v8H3zM15 3h6v5h-6zM15 10h6v11h-6zM3 13h10v8H3z',
  star: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
  gear: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  text: 'M5 6h14M12 6v13M9 19h6',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5M12 11v6M9.5 14.5L12 17l2.5-2.5',
  undo: 'M8 5L3 10l5 5M3 10h11a5.5 5.5 0 010 11h-3',
  redo: 'M16 5l5 5-5 5M21 10H10a5.5 5.5 0 000 11h3',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L20 20',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
  stop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM8.5 12h7',
  alignLeft: 'M4 3v18M8 6h12v4H8zM8 14h7v4H8z',
  alignCentre: 'M12 3v18M5 6h14v4H5zM8 14h8v4H8z',
  alignRight: 'M20 3v18M4 6h12v4H4zM9 14h7v4H9z',
  alignTop: 'M3 4h18M6 8h4v12H6zM14 8h4v7h-4z',
  alignMiddle: 'M3 12h18M6 5h4v14H6zM14 8h4v8h-4z',
  alignBottom: 'M3 20h18M6 4h4v12H6zM14 9h4v7h-4z',
  // Distribute (the properties window): three boxes of different sizes, so that what is equal is the thing the glyph shows. Equal
  // GAPS: a measure across each gap, from the edge of one box to the edge of the next. Equal CENTRES: a tick at the middle of
  // each box on one ruler. Horizontal, then vertical.
  spreadH: 'M3 5h3v10H3zM10 5h5v10h-5zM19 5h3v10h-3zM6 17v4M10 17v4M6 19h4M15 17v4M19 17v4M15 19h4',
  centresH: 'M2.5 6h5v8h-5zM10.5 8h3v4h-3zM16 5h6v10h-6zM5 18v4M12 18v4M19 18v4M5 20h14',
  spreadV: 'M5 3h10v3H5zM5 10h10v5H5zM5 19h10v3H5zM17 6h4M17 10h4M19 6v4M17 15h4M17 19h4M19 15v4',
  centresV: 'M6 2.5h8v5H6zM8 10.5h4v3H8zM5 16h10v6H5zM18 5h4M18 12h4M18 19h4M20 5v14',
  group: 'M3 5h6v6H3zM15 13h6v6h-6zM6 14v5h5M18 10V5h-5',
  ungroup: 'M3 5h6v6H3zM15 13h6v6h-6z',
  select: 'M4 4h3M10 4h4M17 4h3M4 20h3M10 20h4M17 20h3M4 4v16M20 4v16',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  eyeOff:
    'M3 3l18 18M10.6 5.1A9.8 9.8 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3 3.9M6.6 6.7A17 17 0 002 12s3.5 7 10 7a9.7 9.7 0 004.1-.9M9.9 9.9a3 3 0 004.2 4.2',
  // The five kinds of cut, as the bar of the selection shows them in front of its kind select (Layout M): the cutter
  // outside the part, inside the hole, over a whole pocket, along a line, a drill. The tool column's own symbols are
  // lane C's: add them beside these.
  kindOutside:
    'M8 8h8v8H8zM4 9V6a2 2 0 012-2h3M15 4h3a2 2 0 012 2v3M20 15v3a2 2 0 01-2 2h-3M9 20H6a2 2 0 01-2-2v-3',
  kindInside:
    'M3 3h18v18H3zM8 11V9a1 1 0 011-1h2M13 8h2a1 1 0 011 1v2M16 13v2a1 1 0 01-1 1h-2M11 16H9a1 1 0 01-1-1v-2',
  kindPocket: 'M4 4h16v16H4zM8 9h8M8 12h8M8 15h8',
  kindEngrave: 'M3 16c3-6 6-6 9 0s6 6 9 0',
  kindDrill: 'M12 3v9M8.5 8.5L12 12l3.5-3.5M7 17a5 2.5 0 1010 0 5 2.5 0 10-10 0z',
  // The column of the tools and the strip of the drawing workspace (Layout M): the flyout of the further shapes, the
  // switch for snapping, the menu of what the picture shows.
  shapes: 'M8.3 3.6a1 1 0 011.4 0l3.8 6.6H4.5zM14 14h6v6h-6zM7 14a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  magnet: 'M6 15V4h4v11a2 2 0 004 0V4h4v11a6 6 0 01-12 0zM6 8h4M14 8h4',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
  close: 'M6 6l12 12M18 6L6 18',
  place: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  // The strip's two window buttons where the strip is too narrow for their words (Layout M): the problems, the parts
  problems: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  parts: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  // The actions of the properties window (Layout M): every part of the drawing selected, the selection turned over, a part turned by a
  // quarter or mirrored (Lucide's own signs, below)
  // Every part selected: a dashed box – the sign of a selection on the table – with a tick inside
  selectAll:
    'M3 4h4M10 4h4M17 4h4M3 20h4M10 20h4M17 20h4M3 4v3M3 10v3M3 16v4M21 4v3M21 10v3M21 16v4M8 12.5l3 3 5-6',
  // The selection turned over: the box that was selected (solid) and the one that was not (dashed), and two arrows that swap them –
  // no mirror, which is two triangles about a line
  invertSelection:
    'M3 2h7v7H3zM14 2h2.5M18.5 2H21M14 2v2.5M14 6.5V9M21 2v2.5M21 6.5V9M14 9h2.5M18.5 9H21M4 14h16M17.5 11.5L20 14l-2.5 2.5M20 19H4M6.5 16.5L4 19l2.5 2.5',
  // Nothing selected any more: the dashed box with a slash through it – not the cross of the window's own "close"
  deselect:
    'M4 4h4M11 4h2M16 4h4M4 20h4M11 20h2M16 20h4M4 4v4M4 11v2M4 16v4M20 4v4M20 11v2M20 16v4M7 17L17 7',
  turnLeft: 'M10 10h8v8h-8zM3 10V4M3 4h6M3 4a9 9 0 019-1',
  turnRight: 'M6 10h8v8H6zM21 10V4M21 4h-6M21 4a9 9 0 00-9-1',
  mirrorX: 'M12 3v18M8 7L3 17h5zM16 7l5 10h-5z',
  mirrorY: 'M3 12h18M7 8h10l-5-5zM7 16h10l-5 5z',
} as const;

export type IconName = keyof typeof PATHS;

/**
 * Where Lucide has the same sign, it is Lucide's (DESIGN.md §7: one icon
 * family). The rest are this app's own: a cutter, a clamp, the frame run,
 * a slot – things of the workshop Lucide does not draw.
 */
const LUCIDE: Partial<Record<IconName, LucideIcon>> = {
  drive: MoveIcon,
  job: FileTextIcon,
  machine: SlidersHorizontalIcon,
  play: PlayIcon,
  step: StepForwardIcon,
  camera: CameraIcon,
  fit: ScanIcon,
  goto: MapPinIcon,
  measure: RulerIcon,
  back: ChevronLeftIcon,
  rect: RectangleHorizontalIcon,
  circle: CircleIcon,
  star: StarIcon,
  gear: CogIcon,
  text: TypeIcon,
  file: FileDownIcon,
  undo: Undo2Icon,
  redo: Redo2Icon,
  trash: Trash2Icon,
  copy: CopyIcon,
  search: SearchIcon,
  keyboard: KeyboardIcon,
  more: EllipsisIcon,
  deviation: TrendingUpIcon,
  alignLeft: AlignStartVerticalIcon,
  alignCentre: AlignCenterVerticalIcon,
  alignRight: AlignEndVerticalIcon,
  alignTop: AlignStartHorizontalIcon,
  alignMiddle: AlignCenterHorizontalIcon,
  alignBottom: AlignEndHorizontalIcon,
  group: GroupIcon,
  ungroup: UngroupIcon,
  select: BoxSelectIcon,
  shapes: ShapesIcon,
  magnet: MagnetIcon,
  layers: LayersIcon,
  close: XIcon,
  place: ArrowDownToLineIcon,
  problems: TriangleAlertIcon,
  parts: ListIcon,
  eye: EyeIcon,
  eyeOff: EyeOffIcon,
  turnLeft: RotateCcwSquareIcon,
  turnRight: RotateCwSquareIcon,
  // (Lucide names the sign by its axis: the vertical axis, triangles left and right, is what "mirror left and right" shows)
  mirrorX: FlipVertical2Icon,
  mirrorY: FlipHorizontal2Icon,
};

/**
 * `filled` is the look of a switch that is on, besides its rim: the shape of the symbol takes a soft fill of the text
 * colour – a state is never the colour alone.
 */
export function Icon({
  name,
  size = 24,
  filled = false,
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
}) {
  const Lucide = LUCIDE[name];
  const fill = filled ? { fill: 'currentColor', fillOpacity: 0.3 } : {};
  if (Lucide) {
    return (
      <Lucide
        className="icon"
        size={size}
        strokeWidth={1.8}
        aria-hidden="true"
        data-filled={filled ? '' : undefined}
        {...fill}
      />
    );
  }
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-filled={filled ? '' : undefined}
      {...fill}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
