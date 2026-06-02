/** Pearl bank. The balance can never go negative — spend() refuses overdrafts. */
export class Economy {
  private balance: number;

  constructor(starting: number) {
    this.balance = starting;
  }

  get pearls(): number {
    return this.balance;
  }

  canAfford(cost: number): boolean {
    return this.balance >= cost;
  }

  spend(cost: number): boolean {
    if (this.balance < cost) {
      return false;
    }
    this.balance -= cost;
    return true;
  }

  add(amount: number): void {
    this.balance += amount;
  }
}
