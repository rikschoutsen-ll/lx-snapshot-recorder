'use strict';
const os = require('node:os');

/**
 * Lijst van IPv4-netwerkkaarten waarop de app kan luisteren.
 * @returns {{name:string,address:string,netmask:string,internal:boolean,label:string}[]}
 */
function listInterfaces() {
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      out.push({
        name,
        address: a.address,
        netmask: a.netmask,
        internal: a.internal,
        label: `${name} – ${a.address}${a.internal ? ' (loopback)' : ''}`,
      });
    }
  }
  // Echte netwerkkaarten eerst, loopback achteraan.
  return out.sort((x, y) => Number(x.internal) - Number(y.internal) || x.name.localeCompare(y.name));
}

function ipToInt(ip) {
  return ip.split('.').reduce((acc, p) => ((acc << 8) | (Number(p) & 255)) >>> 0, 0);
}

/** True als `ip` in hetzelfde subnet ligt als de netwerkkaart. */
function inSubnet(ip, iface) {
  if (!iface || !iface.netmask) return true;
  const m = ipToInt(iface.netmask);
  return (ipToInt(ip) & m) === (ipToInt(iface.address) & m);
}

/** Directed broadcast-adres van een netwerkkaart, bijv. 2.255.255.255. */
function broadcastAddress(iface) {
  const m = ipToInt(iface.netmask);
  const b = ((ipToInt(iface.address) & m) | (~m >>> 0)) >>> 0;
  return [24, 16, 8, 0].map((s) => (b >>> s) & 255).join('.');
}

module.exports = { listInterfaces, inSubnet, broadcastAddress, ipToInt };
