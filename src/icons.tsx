// Thin, sharp line icons (24px grid, 1.75 stroke).
import type { SVGProps } from 'react';

const P = (d: string | string[]) =>
  function Icon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.75}
        strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
        {(Array.isArray(d) ? d : [d]).map((x, i) => <path key={i} d={x} />)}
      </svg>
    );
  };

export const ICalendar = P(['M4 6.5h16v13.5H4z', 'M4 10.5h16', 'M8.5 3.5v4', 'M15.5 3.5v4', 'M8 14h2', 'M14 14h2', 'M8 17h2']);
export const IDispatch = P(['M4 13.5v-3l11-5v13l-11-5z', 'M15 9a3 3 0 010 6', 'M6.5 14.5l1.5 5h3l-1.3-4.3', 'M19 7.5c1.3 1.2 2 2.8 2 4.5s-.7 3.3-2 4.5']);
export const IChat = P(['M4 5h16v11H9l-5 4z', 'M8 9.5h8', 'M8 12.5h5']);
export const IPhotos = P(['M3.5 6h17v13h-17z', 'M3.5 15.5l5-4.5 4 3.5 3-2.5 5 4', 'M15.5 9.5h.01']);
export const IMore = P(['M4 7h16', 'M4 12h16', 'M4 17h10']);
export const IPlus = P(['M12 5v14', 'M5 12h14']);
export const IClose = P(['M6 6l12 12', 'M18 6L6 18']);
export const IChevron = P('M9.5 6l6 6-6 6');
export const IChevronL = P('M14.5 6l-6 6 6 6');
export const IPin = P(['M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z', 'M12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z']);
export const IClock = P(['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 7.5V12l3 2']);
export const ISync = P(['M20 11a8 8 0 00-14.5-4.5L4 8', 'M4 4v4h4', 'M4 13a8 8 0 0014.5 4.5L20 16', 'M20 20v-4h-4']);
export const INav = P('M4 11l16-7-7 16-2-7z');
export const IBell = P(['M6 16V11a6 6 0 0112 0v5l1.5 2h-15z', 'M10 20.5a2.2 2.2 0 004 0']);
export const IStar = P('M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z');
export const IUsers = P(['M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', 'M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5', 'M16 4.3a3.5 3.5 0 010 6.4', 'M18 14.8c1.9.8 3.1 2.7 3.5 5.2']);
export const IDoc = P(['M6 3.5h8l4 4v13H6z', 'M14 3.5v4h4', 'M9 12h6', 'M9 15.5h6']);
export const IUser = P(['M12 11.5a4 4 0 100-8 4 4 0 000 8z', 'M4.5 20.5c.8-4 3.8-6.5 7.5-6.5s6.7 2.5 7.5 6.5']);
export const IShield = P(['M12 3l7.5 3v5.5c0 4.7-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.8-7.5-9.5V6z', 'M9 12l2 2 4-4']);
export const IPhone = P('M5 4.5h4l1.5 4-2.2 1.4a11 11 0 005.8 5.8l1.4-2.2 4 1.5v4c0 .8-.7 1.5-1.5 1.5C10.4 20.5 3.5 13.6 3.5 6c0-.8.7-1.5 1.5-1.5z');
export const IText = P(['M4 5h16v11H9l-5 4z']);
export const IMail = P(['M3.5 5.5h17v13h-17z', 'M3.5 6.5l8.5 6.5 8.5-6.5']);
export const IInstall = P(['M8 3.5h8v17H8z', 'M12 7v7', 'M9.5 11.5L12 14l2.5-2.5', 'M11 17.5h2']);
export const IOut = P(['M14 4.5h5.5v15H14', 'M10 8l-4 4 4 4', 'M6 12h10']);
export const ICamera = P(['M3.5 7.5h4l1.5-2.5h6l1.5 2.5h4v12h-17z', 'M12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z']);
export const ICheck = P('M5 12.5l4.5 4.5L19 7.5');
export const ITrash = P(['M4.5 6.5h15', 'M9.5 6.5V4h5v2.5', 'M6.5 6.5l1 13.5h9l1-13.5']);
export const IReply = P(['M10 7L5 12l5 5', 'M5 12h9a5 5 0 015 5v1']);
export const ISend = P(['M4 12l16-8-6 16-3-6.5z', 'M11 13.5L20 4']);
export const IDownload = P(['M12 4v11', 'M7.5 10.5L12 15l4.5-4.5', 'M5 19.5h14']);
export const IEdit = P(['M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5z', 'M13.5 7l3.5 3.5']);
export const ISearch = P(['M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13z', 'M15.5 15.5l5 5']);
export const IHelmet = P(['M3 15.5c0-5 4-9 9-9s9 4 9 9', 'M2 15.5h20v2.5H2z', 'M12 6.5V3.5', 'M9 11.5h6v4H9z']);
export const ICopy = P(['M8.5 8.5h11v11h-11z', 'M15.5 8.5v-4h-11v11h4']);
