import { ApiProperty } from '@nestjs/swagger';

export class BranchIdResponseDto {
  @ApiProperty({
    description: 'Identifier of the Branch.',
    example: 'e200f3ae-4a3a-4692-a4a3-d45553d622c5',
  })
  readonly branchId: string;

  private constructor(branchId: string) {
    this.branchId = branchId;
  }

  static from(result: { readonly branchId: string }): BranchIdResponseDto {
    return new BranchIdResponseDto(result.branchId);
  }
}
