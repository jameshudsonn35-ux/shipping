export const homeFor = (user: { role: string; isStaff?: boolean }) => (user.role === "courier" ? "/courier" : user.role === "customer" ? "/dashboard" : "/admin");
