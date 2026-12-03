import next from "eslint-config-next";

const config = [...next, { ignores: [".next/**", "drizzle/**", ".superpowers/**"] }];
export default config;
