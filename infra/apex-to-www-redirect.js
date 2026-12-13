// CloudFront Function apex-to-www-redirect (viewer-request on SiteDistribution; not part of the stack).
// Redirects agentmode.dev/<path>?<query> to www.agentmode.dev/<same path and query>.
// eslint-disable-next-line no-unused-vars -- called by CloudFront
function handler(event) {
  var request = event.request;
  if (request.headers.host.value !== "agentmode.dev") return request;
  var qs = Object.keys(request.querystring)
    .map(function (k) {
      var v = request.querystring[k];
      return v.multiValue
        ? v.multiValue
            .map(function (m) {
              return k + "=" + m.value;
            })
            .join("&")
        : v.value === ""
          ? k
          : k + "=" + v.value;
    })
    .join("&");
  return {
    statusCode: 301,
    statusDescription: "Moved Permanently",
    headers: {
      location: { value: "https://www.agentmode.dev" + request.uri + (qs ? "?" + qs : "") },
    },
  };
}
