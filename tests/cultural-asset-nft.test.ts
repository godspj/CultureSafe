import { describe, it, expect, beforeEach } from "vitest";

interface MockContract {
  admin: string;
  paused: boolean;
  lastTokenId: bigint;
  mintEnabled: boolean;
  burnEnabled: boolean;
  tokenOwners: Map<bigint, string>;
  tokenUris: Map<bigint, string>;
  tokenLocked: Map<bigint, boolean>;
  approvedMinters: Map<string, boolean>;
  MAX_MINT_LIMIT: bigint;

  isAdmin(caller: string): boolean;
  canMint(caller: string): boolean;
  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number };
  setMintEnabled(caller: string, enabled: boolean): { value: boolean } | { error: number };
  setBurnEnabled(caller: string, enabled: boolean): { value: boolean } | { error: number };
  setApprovedMinter(caller: string, minter: string, approved: boolean): { value: boolean } | { error: number };
  mint(caller: string, recipient: string, uri: string, locked: boolean): { value: bigint } | { error: number };
  burn(caller: string, tokenId: bigint): { value: boolean } | { error: number };
  transfer(caller: string, tokenId: bigint, sender: string, recipient: string): { value: boolean } | { error: number };
  updateUri(caller: string, tokenId: bigint, newUri: string): { value: boolean } | { error: number };
  toggleLock(caller: string, tokenId: bigint, lock: boolean): { value: boolean } | { error: number };
  getLastTokenId(): { value: bigint };
  getTokenUri(tokenId: bigint): { value: string | undefined };
  getOwner(tokenId: bigint): { value: string | undefined };
  isTokenLocked(tokenId: bigint): { value: boolean };
}

const mockContract: MockContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  paused: false,
  lastTokenId: 0n,
  mintEnabled: true,
  burnEnabled: false,
  tokenOwners: new Map<bigint, string>(),
  tokenUris: new Map<bigint, string>(),
  tokenLocked: new Map<bigint, boolean>(),
  approvedMinters: new Map<string, boolean>(),
  MAX_MINT_LIMIT: 10000n,

  isAdmin(caller: string): boolean {
    return caller === this.admin;
  },

  canMint(caller: string): boolean {
    return this.isAdmin(caller) || (this.approvedMinters.get(caller) ?? false);
  },

  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.paused = pause;
    return { value: pause };
  },

  setMintEnabled(caller: string, enabled: boolean): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.mintEnabled = enabled;
    return { value: enabled };
  },

  setBurnEnabled(caller: string, enabled: boolean): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.burnEnabled = enabled;
    return { value: enabled };
  },

  setApprovedMinter(caller: string, minter: string, approved: boolean): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.approvedMinters.set(minter, approved);
    return { value: approved };
  },

  mint(caller: string, recipient: string, uri: string, locked: boolean): { value: bigint } | { error: number } {
    if (this.paused) return { error: 104 };
    if (!this.mintEnabled) return { error: 100 };
    if (!this.canMint(caller)) return { error: 101 };
    if (uri.length === 0) return { error: 108 };
    const newId = this.lastTokenId + 1n;
    if (newId > this.MAX_MINT_LIMIT) return { error: 107 };
    this.tokenOwners.set(newId, recipient);
    this.tokenUris.set(newId, uri);
    this.tokenLocked.set(newId, locked);
    this.lastTokenId = newId;
    return { value: newId };
  },

  burn(caller: string, tokenId: bigint): { value: boolean } | { error: number } {
    if (this.paused) return { error: 104 };
    if (!this.burnEnabled) return { error: 110 };
    const owner = this.tokenOwners.get(tokenId);
    if (!owner) return { error: 102 };
    if (caller !== owner) return { error: 109 };
    this.tokenOwners.delete(tokenId);
    this.tokenUris.delete(tokenId);
    this.tokenLocked.delete(tokenId);
    return { value: true };
  },

  transfer(caller: string, tokenId: bigint, sender: string, recipient: string): { value: boolean } | { error: number } {
    if (this.paused) return { error: 104 };
    if (caller !== sender) return { error: 100 };
    const owner = this.tokenOwners.get(tokenId);
    if (!owner || owner !== sender) return { error: 109 };
    const locked = this.tokenLocked.get(tokenId) ?? false;
    if (locked) return { error: 106 };
    this.tokenOwners.set(tokenId, recipient);
    return { value: true };
  },

  updateUri(caller: string, tokenId: bigint, newUri: string): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (!this.tokenOwners.has(tokenId)) return { error: 102 };
    if (newUri.length === 0) return { error: 108 };
    this.tokenUris.set(tokenId, newUri);
    return { value: true };
  },

  toggleLock(caller: string, tokenId: bigint, lock: boolean): { value: boolean } | { error: number } {
    if (this.paused) return { error: 104 };
    const owner = this.tokenOwners.get(tokenId);
    if (!owner) return { error: 102 };
    if (!this.isAdmin(caller) && caller !== owner) return { error: 100 };
    this.tokenLocked.set(tokenId, lock);
    return { value: true };
  },

  getLastTokenId(): { value: bigint } {
    return { value: this.lastTokenId };
  },

  getTokenUri(tokenId: bigint): { value: string | undefined } {
    return { value: this.tokenUris.get(tokenId) };
  },

  getOwner(tokenId: bigint): { value: string | undefined } {
    return { value: this.tokenOwners.get(tokenId) };
  },

  isTokenLocked(tokenId: bigint): { value: boolean } {
    return { value: this.tokenLocked.get(tokenId) ?? false };
  },
};

describe("Cultural Asset NFT Contract", () => {
  beforeEach(() => {
    mockContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.paused = false;
    mockContract.lastTokenId = 0n;
    mockContract.mintEnabled = true;
    mockContract.burnEnabled = false;
    mockContract.tokenOwners = new Map();
    mockContract.tokenUris = new Map();
    mockContract.tokenLocked = new Map();
    mockContract.approvedMinters = new Map();
  });

  it("should allow admin to mint an NFT", () => {
    const result = mockContract.mint(mockContract.admin, "ST2CY5V39NHDP5P0CUY07NB4FYBGXWJE0SJG76H1B", "ipfs://QmTest", false);
    expect(result).toEqual({ value: 1n });
    expect(mockContract.getOwner(1n).value).toBe("ST2CY5V39NHDP5P0CUY07NB4FYBGXWJE0SJG76H1B");
    expect(mockContract.getTokenUri(1n).value).toBe("ipfs://QmTest");
    expect(mockContract.isTokenLocked(1n).value).toBe(false);
  });

  it("should prevent minting if paused", () => {
    mockContract.setPaused(mockContract.admin, true);
    const result = mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    expect(result).toEqual({ error: 104 });
  });

  it("should allow approved minter to mint", () => {
    mockContract.setApprovedMinter(mockContract.admin, "ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", true);
    const result = mockContract.mint("ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", "ST2CY5...", "ipfs://QmTest", true);
    expect(result).toEqual({ value: 1n });
    expect(mockContract.isTokenLocked(1n).value).toBe(true);
  });

  it("should prevent unauthorized minting", () => {
    const result = mockContract.mint("ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", "ST2CY5...", "ipfs://QmTest", false);
    expect(result).toEqual({ error: 101 });
  });

  it("should transfer an unlocked NFT", () => {
    mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    const result = mockContract.transfer("ST2CY5...", 1n, "ST2CY5...", "ST3NB...");
    expect(result).toEqual({ value: true });
    expect(mockContract.getOwner(1n).value).toBe("ST3NB...");
  });

  it("should prevent transfer of locked NFT", () => {
    mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", true);
    const result = mockContract.transfer("ST2CY5...", 1n, "ST2CY5...", "ST3NB...");
    expect(result).toEqual({ error: 106 });
  });

  it("should allow owner to toggle lock", () => {
    mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    const result = mockContract.toggleLock("ST2CY5...", 1n, true);
    expect(result).toEqual({ value: true });
    expect(mockContract.isTokenLocked(1n).value).toBe(true);
  });

  it("should prevent non-owner from toggling lock", () => {
    mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    const result = mockContract.toggleLock("ST3NB...", 1n, true);
    expect(result).toEqual({ error: 100 });
  });

  it("should allow admin to update URI", () => {
    mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    const result = mockContract.updateUri(mockContract.admin, 1n, "ipfs://QmNew");
    expect(result).toEqual({ value: true });
    expect(mockContract.getTokenUri(1n).value).toBe("ipfs://QmNew");
  });

  it("should prevent burning if disabled", () => {
    mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    const result = mockContract.burn("ST2CY5...", 1n);
    expect(result).toEqual({ error: 110 });
  });

  it("should allow burning if enabled", () => {
    mockContract.setBurnEnabled(mockContract.admin, true);
    mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    const result = mockContract.burn("ST2CY5...", 1n);
    expect(result).toEqual({ value: true });
    expect(mockContract.getOwner(1n).value).toBeUndefined();
  });

  it("should prevent minting over max limit", () => {
    mockContract.lastTokenId = mockContract.MAX_MINT_LIMIT;
    const result = mockContract.mint(mockContract.admin, "ST2CY5...", "ipfs://QmTest", false);
    expect(result).toEqual({ error: 107 });
  });

  it("should prevent invalid URI on mint", () => {
    const result = mockContract.mint(mockContract.admin, "ST2CY5...", "", false);
    expect(result).toEqual({ error: 108 });
  });
});