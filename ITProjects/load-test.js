import http from "k6/http";
import { check } from "k6";

const baseUrl = "http://localhost:3000";

export const options = {
  vus: 50,
  duration: "1m",
};

export default function () {
  const response = http.get(baseUrl);
  check(response, {
    "homepage responds with status 200": (res) => res.status === 200,
  });
}
