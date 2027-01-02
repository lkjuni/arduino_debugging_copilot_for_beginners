const paths={
 code:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',braces:'M9 3H7q-2 0-2 2v4l-3 3 3 3v4q0 2 2 2h2M15 3h2q2 0 2 2v4l3 3-3 3v4q0 2-2 2h-2',
 plus:'M12 4v16M4 12h16',minus:'M4 12h16',down:'m6 9 6 6 6-6',expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',fit:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M8 8h8v8H8z',
 play:'M6 4q0-1 1.5-.5L20 11q1.5 1 0 2L7.5 20.5Q6 21 6 20z',stop:'M5 5H19V19H5Z',
 undo:'M9 4 3 10l6 6M3 10h12a6 6 0 0 1 6 6v3',redo:'M15 4l6 6-6 6m6-6H9a6 6 0 0 0-6 6v3',
 rotate:'M4 12a8 8 0 1 0 3-6L4 9m0-6v6h6',
 arrow:'M12 20V4m-7 7 7-7 7 7',prompt:'m6 6 6 6-6 6',send:'m3 3 18 9-18 9 3-9-3-9m3 9h15',
 terminal:'m4 6 6 6-6 6m9 0h7',clear:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 hammer:'m3 18 9-9 3 3-9 9H3zm7-11 4-4q4 0 7 4l-2 2-2-1-2 4zm0 0 3 3',
 history:'M3 11a9 9 0 1 1 2 6M3 4v7h6m3-4v5l3 2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.7 2.5Q12 12.5 12 14m0 3h.01',
 check:'M4 12l5 5L20 6',x:'m5 5 14 14M19 5 5 19',book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
 gear:'M10 2h4l.6 2.4 2.2 1.2 2.4-.8 2 3.4-1.9 1.7v4.2l1.9 1.7-2 3.4-2.4-.8-2.2 1.2L14 22h-4l-.6-2.4-2.2-1.2-2.4.8-2-3.4 1.9-1.7V9.9L2.8 8.2l2-3.4 2.4.8 2.2-1.2zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 bot:'M12 2v4m-1-4h2M7 6h10q4 0 4 4v6q0 4-4 4H7q-4 0-4-4v-6q0-4 4-4M8.5 12v2m7-2v2M1 11v4m22-4v4',
 layers:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 newchat:'M12 4H5Q3 4 3 6v13q0 2 2 2h13q2 0 2-2v-7M9 15l1-4L19 2l3 3-9 9z',
 closepanel:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2m10 0v16m-8-11 3 3-3 3',
 copy:'M9 9h12v12H9zM15 6V3H3v12h3',cloud:'M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13.5 1A4.6 4.6 0 0 1 19 18h-1M8 15l3 3 5-6',
 file:'M5 3h10l4 4v14H5zM14 3v6h5',save:'M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 3v12m-5-5 5 5 5-5',
 upload:'M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 15V3M7 8l5-5 5 5',
 chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
};
paths.trash=paths.clear;
export const ic=name=>`<svg class="ic" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="${['play','stop'].includes(name)?'currentColor':'none'}" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
