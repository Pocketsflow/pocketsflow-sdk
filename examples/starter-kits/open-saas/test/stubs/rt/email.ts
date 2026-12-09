export const sent: any[] = [];
export const emailSender = { send: async (e: any) => { sent.push(e); } };
