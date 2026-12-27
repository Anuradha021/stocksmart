// Observer: services that move stock tell their listener which products changed, without knowing
// what the listener does with that.
export interface IStockChangeListener {
  onStockChanged(productIds: string[]): Promise<void>;
}
